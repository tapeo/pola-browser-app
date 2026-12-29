import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import sodium from 'libsodium-wrappers'
import { createSecretsClient, type SecretsClient } from './release-secrets.mjs'

const REPOSITORY_PATH = '/repos/owner/app'

describe('GitHub environment secrets client', () => {
  let server: http.Server
  let client: SecretsClient
  let requests: string[]
  let secrets: Map<string, { encrypted_value: string; key_id: string }>
  let environmentUpdate: Record<string, unknown> | null
  let branchPolicies: { name: string; type: string }[]
  let keyPair: { publicKey: Uint8Array; privateKey: Uint8Array }
  let publicKeyBase64: string

  beforeEach(async () => {
    await sodium.ready
    requests = []
    secrets = new Map()
    environmentUpdate = null
    branchPolicies = []
    keyPair = sodium.crypto_box_keypair()
    publicKeyBase64 = sodium.to_base64(keyPair.publicKey, sodium.base64_variants.ORIGINAL)
    server = http.createServer(async (request, response) => {
      const chunks: Buffer[] = []
      for await (const chunk of request) {
        chunks.push(chunk as Buffer)
      }
      const body = chunks.length > 0 ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : null
      const route = (request.url ?? '').slice(REPOSITORY_PATH.length)
      requests.push(`${request.method} ${route}`)
      if (request.headers.authorization !== 'Bearer test-token') {
        response.writeHead(401).end('{}')
        return
      }
      if (request.method === 'GET' && route === '/environments/release/secrets/public-key') {
        response.writeHead(200).end(JSON.stringify({ key: publicKeyBase64, key_id: 'key-1' }))
        return
      }
      const secretRoute = /^\/environments\/release\/secrets\/([A-Z0-9_]+)$/.exec(route)
      if (request.method === 'PUT' && secretRoute) {
        secrets.set(secretRoute[1], body)
        response.writeHead(204).end()
        return
      }
      if (request.method === 'GET' && route === '/environments/release') {
        response.writeHead(200).end(JSON.stringify({ deployment_branch_policy: { protected_branches: false, custom_branch_policies: true } }))
        return
      }
      if (request.method === 'PUT' && route === '/environments/release') {
        environmentUpdate = body
        response.writeHead(200).end(JSON.stringify(body))
        return
      }
      if (request.method === 'GET' && route.startsWith('/environments/release/deployment-branch-policies')) {
        response.writeHead(200).end(JSON.stringify({ branch_policies: branchPolicies }))
        return
      }
      if (request.method === 'POST' && route === '/environments/release/deployment-branch-policies') {
        branchPolicies.push(body)
        response.writeHead(201).end(JSON.stringify(body))
        return
      }
      response.writeHead(404).end('{}')
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    client = createSecretsClient({
      repository: 'owner/app',
      token: 'test-token',
      apiUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}`
    })
  })

  afterEach(async () => {
    await new Promise((resolve) => server.close(resolve))
  })

  it('seals a secret with the environment key and stores it', async () => {
    await client.setEnvironmentSecret('POLA_UPDATE_SIGNING_KEY', '-----BEGIN PRIVATE KEY-----\nabc')
    expect(requests).toContain('GET /environments/release/secrets/public-key')
    const stored = secrets.get('POLA_UPDATE_SIGNING_KEY')
    expect(stored?.key_id).toBe('key-1')
    const ciphertext = sodium.from_base64(stored?.encrypted_value ?? '', sodium.base64_variants.ORIGINAL)
    const opened = sodium.crypto_box_seal_open(ciphertext, keyPair.publicKey, keyPair.privateKey)
    expect(sodium.to_string(opened)).toBe('-----BEGIN PRIVATE KEY-----\nabc')
  })

  it('removes required reviewers and keeps the main branch policy', async () => {
    await client.removeRequiredReviewers()
    await client.ensureMainBranchPolicy()
    expect(environmentUpdate).toMatchObject({ reviewers: [], prevent_self_review: false })
    expect(branchPolicies).toEqual([{ name: 'main', type: 'branch' }])
  })
})
