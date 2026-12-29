import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createGitHubClient, type GitHubClient } from './release-github.mjs'

const REPOSITORY_PATH = '/repos/owner/app'
const TOKEN = 'test-token'

interface RunState {
  id: number
  status: string
  conclusion: string | null
  run_attempt: number
  html_url: string
  head_sha: string
  head_branch: string
  created_at: string
}

describe('GitHub release workflow client', () => {
  let server: http.Server
  let client: GitHubClient
  let requests: string[]
  let runs: RunState[]
  let releases: { tag_name: string; draft: boolean; html_url: string }[]
  let failRerun: boolean

  function run(fields: Partial<RunState> = {}): RunState {
    return {
      id: 5,
      status: 'in_progress',
      conclusion: null,
      run_attempt: 1,
      html_url: 'https://example.com/run',
      head_sha: 'a'.repeat(40),
      head_branch: 'main',
      created_at: '2026-12-29T10:00:00Z',
      ...fields
    }
  }

  beforeEach(async () => {
    requests = []
    runs = [run()]
    releases = []
    failRerun = false
    server = http.createServer((request, response) => {
      const route = (request.url ?? '').slice(REPOSITORY_PATH.length)
      requests.push(`${request.method} ${route}`)
      if (request.headers.authorization !== `Bearer ${TOKEN}`) {
        response.writeHead(401).end('{}')
        return
      }
      if (request.method === 'POST' && route === '/actions/workflows/release.yml/dispatches') {
        response.writeHead(204).end()
        return
      }
      if (request.method === 'GET' && route.startsWith('/actions/workflows/release.yml/runs?')) {
        response.writeHead(200).end(JSON.stringify({ workflow_runs: runs }))
        return
      }
      const runRoute = /^\/actions\/runs\/(\d+)$/.exec(route)
      if (request.method === 'GET' && runRoute) {
        const current = runs.length > 1 ? runs.shift() : runs.find((candidate) => candidate.id === Number(runRoute[1]))
        response.writeHead(200).end(JSON.stringify(current ?? runs[0]))
        return
      }
      if (request.method === 'POST' && /^\/actions\/runs\/\d+\/rerun-failed-jobs$/.test(route)) {
        if (failRerun) {
          response.writeHead(403).end('forbidden')
          return
        }
        const current = runs[0]
        runs[0] = { ...current, status: 'queued', conclusion: null, run_attempt: current.run_attempt + 1 }
        response.writeHead(201).end('{}')
        return
      }
      if (request.method === 'GET' && route.startsWith('/releases?')) {
        response.writeHead(200).end(JSON.stringify(releases))
        return
      }
      response.writeHead(404).end('{}')
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const apiUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
    client = createGitHubClient({ repository: 'owner/app', token: TOKEN, apiUrl })
  })

  afterEach(async () => {
    await new Promise((resolve) => server.close(resolve))
  })

  it('dispatches the workflow on a branch with its inputs', async () => {
    await client.dispatchWorkflow('release.yml', 'main', { version: '1.11.0', draft: 'false' })
    expect(requests).toContain('POST /actions/workflows/release.yml/dispatches')
  })

  it('lists the runs of the workflow and waits for one by id', async () => {
    expect(await client.listWorkflowRuns('release.yml', { branch: 'main' })).toHaveLength(1)
    expect(requests[0]).toContain('branch=main')
    runs = [run({ status: 'in_progress' }), run({ status: 'completed', conclusion: 'success' })]
    const finished = await client.waitForRun({ runId: 5, pollMs: 1, timeoutMs: 1000 })
    expect(finished.conclusion).toBe('success')
  })

  it('reruns failed jobs and reports a rerun that is refused', async () => {
    await client.rerunFailedJobs(5)
    expect(requests).toContain('POST /actions/runs/5/rerun-failed-jobs')
    failRerun = true
    await expect(client.rerunFailedJobs(5)).rejects.toThrow('GitHub answered 403')
  })

  it('returns a published or draft release and null when there is none', async () => {
    releases = [{ tag_name: 'v1.11.0', draft: true, html_url: 'https://example.com/draft' }]
    expect(await client.getRelease('v1.11.0')).toMatchObject({ draft: true })
    expect(await client.getRelease('v1.12.0')).toBeNull()
  })
})
