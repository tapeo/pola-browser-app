import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import type { AddressInfo } from 'node:net'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { downloadCiBuilds } from './release-ci.mjs'
import { createGitHubClient, type GitHubClient } from './release-github.mjs'
import { describeFile } from './release-manifest.mjs'

const COMMIT = 'a'.repeat(40)
const TOKEN = 'test-token'
const REPOSITORY_PATH = '/repos/owner/app'
const NAMES = {
  win: ['Pola-1.2.0-x64-Setup.exe', 'Pola-1.2.0-build-win.json'],
  linux: [
    'Pola-1.2.0-x64.deb',
    'Pola-1.2.0-x64.rpm',
    'Pola-1.2.0-x64.AppImage',
    'Pola-1.2.0-x64.AppImage.zsync',
    'Pola-1.2.0-build-linux.json'
  ]
}

interface FakeRun {
  id: number
  status: string
  conclusion: string | null
  head_branch: string
  head_sha: string
  html_url: string
}

interface FakeArtifact {
  id: number
  name: string
  expired: boolean
  digest: string
}

describe('release builds made on GitHub', () => {
  let dir: string
  let server: http.Server
  let client: GitHubClient
  let runs: FakeRun[][]
  let artifacts: FakeArtifact[]
  let archives: Map<number, string>

  function workflowRun(status: string, conclusion: string | null, branch = 'main'): FakeRun {
    return { id: 5, status, conclusion, head_branch: branch, head_sha: COMMIT, html_url: 'https://example.com/run' }
  }

  function wait(): Promise<unknown> {
    return client.waitForWorkflowRun({ workflow: 'release.yml', commit: COMMIT, pollMs: 1 })
  }

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-ci-'))
    runs = [[workflowRun('completed', 'success')]]
    artifacts = []
    archives = new Map()
    server = http.createServer((request, response) => {
      const route = (request.url ?? '').slice(REPOSITORY_PATH.length)
      const download = /^\/actions\/artifacts\/(\d+)\/zip$/.exec(route)
      if (download) {
        response.writeHead(302, { location: `/blob/${download[1]}` }).end()
        return
      }
      const blob = /\/blob\/(\d+)$/.exec(request.url ?? '')
      if (blob) {
        response.writeHead(200).end(fs.readFileSync(archives.get(Number(blob[1])) ?? ''))
        return
      }
      if (route.startsWith('/actions/workflows/release.yml/runs?')) {
        const current = runs.length > 1 ? runs.shift() : runs[0]
        response.writeHead(200).end(JSON.stringify({ workflow_runs: current }))
        return
      }
      if (route.startsWith('/actions/runs/5/artifacts')) {
        response.writeHead(200).end(JSON.stringify({ artifacts }))
        return
      }
      response.writeHead(404).end('{}')
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const apiUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
    client = createGitHubClient({ repository: 'owner/app', token: TOKEN, apiUrl })
  })

  afterEach(async () => {
    fs.rmSync(dir, { recursive: true, force: true })
    await new Promise((resolve) => server.close(resolve))
  })

  it('takes a successful run, waiting while it is still going', async () => {
    runs = [[workflowRun('in_progress', null)], [workflowRun('completed', 'success')]]
    await expect(wait()).resolves.toMatchObject({ id: 5, conclusion: 'success' })
  })

  it('stops on a failed run, a missing run and a run of another branch', async () => {
    runs = [[workflowRun('completed', 'failure')]]
    await expect(wait()).rejects.toThrow('ended with failure: https://example.com/run')
    runs = [[]]
    await expect(wait()).rejects.toThrow('there is no release.yml run')
    runs = [[workflowRun('completed', 'success', 'feat/other')]]
    await expect(wait()).rejects.toThrow('there is no release.yml run')
  })

  it('gives up on a run that never ends', async () => {
    runs = [[workflowRun('queued', null)]]
    await expect(
      client.waitForWorkflowRun({ workflow: 'release.yml', commit: COMMIT, pollMs: 1, timeoutMs: 0 })
    ).rejects.toThrow('still queued')
  })

  it('refuses expired and damaged files', async () => {
    const archive = path.join(dir, 'served.zip')
    fs.writeFileSync(archive, 'zip')
    archives.set(1, archive)
    const target = path.join(dir, 'build-win.zip')
    const download = () => client.downloadRunArtifact(workflowRun('completed', 'success'), 'build-win', target)

    await expect(download()).rejects.toThrow('are gone')
    artifacts = [{ id: 1, name: 'build-win', expired: true, digest: '' }]
    await expect(download()).rejects.toThrow('are gone')
    artifacts = [{ id: 1, name: 'build-win', expired: false, digest: `sha256:${'0'.repeat(64)}` }]
    await expect(download()).rejects.toThrow('damaged')
  })

  it.skipIf(process.platform === 'win32')('downloads the newest files of each platform into the output folder', async () => {
    const outputDir = path.join(dir, 'release')
    for (const [index, [platform, names]] of Object.entries(NAMES).entries()) {
      const source = path.join(dir, platform)
      fs.mkdirSync(source)
      for (const name of names) {
        fs.writeFileSync(path.join(source, name), name)
      }
      const archive = path.join(dir, `${platform}.zip`)
      spawnSync('zip', ['-q', archive, ...names], { cwd: source })
      const id = 10 + index
      archives.set(id, archive)
      artifacts.push({ id: 1 + index, name: `build-${platform}`, expired: true, digest: '' })
      artifacts.push({ id, name: `build-${platform}`, expired: false, digest: `sha256:${describeFile(archive).sha256}` })
    }

    await downloadCiBuilds({ github: client, commit: COMMIT, version: '1.2.0', outputDir, pollMs: 1 })

    expect(fs.readdirSync(outputDir).sort()).toEqual([...NAMES.win, ...NAMES.linux].sort())
  })
})
