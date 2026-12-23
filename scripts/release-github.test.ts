import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import type { AddressInfo } from 'node:net'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createGitHubClient, type GitHubClient } from './release-github.mjs'
import { describeFile } from './release-manifest.mjs'

const COMMIT = 'a'.repeat(40)
const TOKEN = 'test-token'
const REPOSITORY_PATH = '/repos/owner/app'

interface FakeRelease {
  id: number
  tag_name: string
  draft: boolean
  html_url: string
  upload_url: string
  assets: { id: number; name: string }[]
}

describe('GitHub release client', () => {
  let dir: string
  let server: http.Server
  let client: GitHubClient
  let requests: string[]
  let releases: FakeRelease[]
  let taggedCommit: string | null
  let receivedDigest: string | null
  let repository: { permissions?: { push: boolean } }
  let comparison: string
  let baseUrl: string

  function respond(method: string, route: string, body: Buffer): { status: number; json?: unknown } {
    if (method === 'GET' && route === '') {
      return { status: 200, json: repository }
    }
    if (method === 'GET' && route === '/commits/main') {
      return { status: 200, json: { sha: COMMIT } }
    }
    if (method === 'GET' && route.startsWith('/compare/')) {
      return { status: 200, json: { status: comparison } }
    }
    if (method === 'GET' && route === '/commits/v1.2.0') {
      return { status: 200, json: { sha: taggedCommit } }
    }
    if (method === 'GET' && route === '/git/ref/tags/v1.2.0' && taggedCommit) {
      return { status: 200, json: {} }
    }
    if (method === 'GET' && route.startsWith('/releases?')) {
      return { status: 200, json: releases }
    }
    if (method === 'POST' && route === '/releases') {
      const release = { ...createRelease(true), ...JSON.parse(body.toString('utf8')) }
      return { status: 201, json: release }
    }
    if (method === 'POST' && route.startsWith('/upload')) {
      return { status: 201, json: { state: 'uploaded', size: body.length, digest: receivedDigest } }
    }
    if (method === 'PATCH') {
      return { status: 200, json: { ...releases[0], ...JSON.parse(body.toString('utf8')) } }
    }
    if (method === 'DELETE') {
      return { status: 204 }
    }
    return { status: 404, json: {} }
  }

  function createRelease(draft: boolean): FakeRelease {
    return {
      id: 7,
      tag_name: 'v1.2.0',
      draft,
      html_url: 'https://example.com/v1.2.0',
      upload_url: `${baseUrl}${REPOSITORY_PATH}/upload{?name,label}`,
      assets: [{ id: 70, name: 'old.zip' }]
    }
  }

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-github-'))
    requests = []
    releases = []
    taggedCommit = null
    receivedDigest = null
    repository = { permissions: { push: true } }
    comparison = 'identical'
    server = http.createServer(async (request, response) => {
      const chunks: Buffer[] = []
      for await (const chunk of request) {
        chunks.push(chunk as Buffer)
      }
      const route = (request.url ?? '').slice(REPOSITORY_PATH.length)
      requests.push(`${request.method} ${route}`)
      if (request.headers.authorization !== `Bearer ${TOKEN}`) {
        response.writeHead(401).end('{}')
        return
      }
      const { status, json } = respond(request.method ?? '', route, Buffer.concat(chunks))
      response.writeHead(status)
      response.end(json && JSON.stringify(json))
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
    client = createGitHubClient({ repository: 'owner/app', token: TOKEN, apiUrl: baseUrl })
  })

  afterEach(async () => {
    fs.rmSync(dir, { recursive: true, force: true })
    await new Promise((resolve) => server.close(resolve))
  })

  const fields = { tag: 'v1.2.0', name: 'Pola 1.2.0', body: '- Notes', commit: COMMIT }

  it('creates a draft, uploads an asset and publishes', async () => {
    const filePath = path.join(dir, 'Pola.zip')
    fs.writeFileSync(filePath, Buffer.alloc(3 * 1024 * 1024, 1))
    const asset = { name: 'Pola.zip', path: filePath, ...describeFile(filePath) }
    receivedDigest = `sha256:${asset.sha256}`

    await client.assertCanPublish('v1.2.0', COMMIT)
    const draft = await client.prepareDraft(fields)
    expect(draft).toMatchObject({ draft: true, target_commitish: COMMIT })
    await client.uploadAsset(draft, asset)
    releases = [createRelease(true)]
    expect(await client.publishDraft(draft)).toMatchObject({ draft: false, make_latest: 'true' })
    expect(requests).toContain('POST /upload?name=Pola.zip')

    receivedDigest = `sha256:${'0'.repeat(64)}`
    await expect(client.uploadAsset(draft, asset)).rejects.toThrow('damaged copy')
  })

  it('creates and publishes a pre-release without making it the latest stable release', async () => {
    releases = [createRelease(true)]
    const draft = await client.prepareDraft({ ...fields, prerelease: true })
    expect(requests).toContain('PATCH /releases/7')
    expect(await client.publishDraft(draft, { prerelease: true })).not.toHaveProperty('make_latest')
  })

  it('reuses an interrupted draft after removing its assets', async () => {
    releases = [createRelease(true)]
    await client.prepareDraft(fields)
    expect(requests).toEqual(['GET /releases?per_page=100', 'DELETE /releases/assets/70', 'PATCH /releases/7'])
  })

  it('never touches a published release', async () => {
    releases = [createRelease(false)]
    await expect(client.assertCanPublish('v1.2.0', COMMIT)).rejects.toThrow('already published')
    await expect(client.prepareDraft(fields)).rejects.toThrow('already published')
    expect(requests.some((request) => !request.startsWith('GET'))).toBe(false)
  })

  it('refuses a read-only token but not an Actions token, which reports no permissions', async () => {
    repository = { permissions: { push: false } }
    await expect(client.assertCanPublish('v1.2.0', COMMIT)).rejects.toThrow('cannot write')
    repository = {}
    await expect(client.assertCanPublish('v1.2.0', COMMIT)).resolves.toBeUndefined()
    repository = { permissions: { push: false } }
    await expect(client.assertCanPublish('v1.2.0', COMMIT, { requiresWrite: false })).resolves.toBeUndefined()
  })

  it('publishes builds of a commit that main has moved past', async () => {
    comparison = 'ahead'
    await client.assertCanPublish('v1.2.0', 'b'.repeat(40), { allowsNewerMain: true })
    expect(requests).toContain(`GET /compare/${'b'.repeat(40)}...main?per_page=1`)
  })

  it('refuses to publish builds of a commit that main does not contain', async () => {
    for (const status of ['behind', 'diverged']) {
      comparison = status
      await expect(client.assertCanPublish('v1.2.0', 'b'.repeat(40), { allowsNewerMain: true })).rejects.toThrow(
        'not part of main'
      )
    }
  })

  it('verifies with a read-only token a commit that main has moved past', async () => {
    repository = { permissions: { push: false } }
    comparison = 'ahead'
    await expect(
      client.assertCanPublish('v1.2.0', 'b'.repeat(40), { allowsNewerMain: true, requiresWrite: false })
    ).resolves.toBeUndefined()
  })

  it('refuses a commit that is not main or a tag on another commit', async () => {
    await expect(client.assertCanPublish('v1.2.0', 'b'.repeat(40))).rejects.toThrow('main on GitHub')
    taggedCommit = 'c'.repeat(40)
    await expect(client.assertCanPublish('v1.2.0', COMMIT)).rejects.toThrow('another commit')
  })
})
