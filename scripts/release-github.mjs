import { spawn } from 'node:child_process'

import { describeFile } from './release-manifest.mjs'

const RUN_POLL_MS = 30_000
const RUN_TIMEOUT_MS = 120 * 60_000

function downloadWithCurl({ url, filePath, token }) {
  const args = ['--fail', '--location', '--progress-bar', '--config', '-', '--output', filePath, url]
  return new Promise((resolve, reject) => {
    const curl = spawn('curl', args, { stdio: ['pipe', 'inherit', 'inherit'] })
    curl.on('error', reject)
    curl.on('close', (status) => {
      if (status !== 0) {
        reject(new Error(`download of ${filePath} failed (curl ${status})`))
        return
      }
      resolve()
    })
    curl.stdin.end(`header = "Authorization: Bearer ${token}"\n`)
  })
}

function uploadWithCurl({ url, filePath, token }) {
  const args = [
    '--fail-with-body',
    '--progress-bar',
    '--config',
    '-',
    '--request',
    'POST',
    '--header',
    'Accept: application/vnd.github+json',
    '--header',
    'Content-Type: application/octet-stream',
    '--upload-file',
    filePath,
    url
  ]
  return new Promise((resolve, reject) => {
    const curl = spawn('curl', args, { stdio: ['pipe', 'pipe', 'inherit'] })
    let output = ''
    curl.stdout.on('data', (chunk) => {
      output += chunk
    })
    curl.on('error', reject)
    curl.on('close', (status) => {
      if (status !== 0) {
        reject(new Error(`upload of ${filePath} failed (curl ${status}): ${output}`))
        return
      }
      resolve(JSON.parse(output))
    })
    curl.stdin.end(`header = "Authorization: Bearer ${token}"\n`)
  })
}

export function createGitHubClient({ repository, token, apiUrl = 'https://api.github.com' }) {
  async function request(method, route, body) {
    const headers = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'pola-release',
      'X-GitHub-Api-Version': '2022-11-28'
    }
    if (token) {
      headers.Authorization = `Bearer ${token}`
    }
    const response = await fetch(`${apiUrl}/repos/${repository}${route}`, {
      method,
      headers,
      body: body && JSON.stringify(body)
    })
    if (method === 'GET' && response.status === 404) {
      return null
    }
    if (!response.ok) {
      throw new Error(`GitHub answered ${response.status} to ${method} ${route}: ${await response.text()}`)
    }
    if (response.status === 204) {
      return null
    }
    return response.json()
  }

  async function assertMainAt(commit) {
    const main = await request('GET', '/commits/main')
    if (main?.sha !== commit) {
      throw new Error(
        `this copy is at ${commit.slice(0, 7)} but main on GitHub is at ${main?.sha.slice(0, 7)}: push the release commit, then run "git fetch origin && git reset --mixed origin/main" here`
      )
    }
  }

  async function assertPartOfMain(commit) {
    const comparison = await request('GET', `/compare/${commit}...main?per_page=1`)
    if (!['ahead', 'identical'].includes(comparison?.status)) {
      throw new Error(`commit ${commit.slice(0, 7)} is not part of main on GitHub: build again from main`)
    }
  }

  async function assertCanPublish(tag, commit, { allowsNewerMain = false, requiresWrite = true } = {}) {
    const repositoryInfo = await request('GET', '')
    const isReadOnly = requiresWrite && repositoryInfo?.permissions && !repositoryInfo.permissions.push
    if (!repositoryInfo || isReadOnly) {
      throw new Error(`GITHUB_TOKEN cannot write to ${repository}`)
    }
    if (allowsNewerMain) {
      await assertPartOfMain(commit)
    } else {
      await assertMainAt(commit)
    }
    if (await request('GET', `/git/ref/tags/${tag}`)) {
      const tagged = await request('GET', `/commits/${tag}`)
      if (tagged?.sha !== commit) {
        throw new Error(`tag ${tag} already exists on another commit`)
      }
    }
    await findDraft(tag)
  }

  async function findRelease(tag) {
    const releases = await request('GET', '/releases?per_page=100')
    return releases.find((candidate) => candidate.tag_name === tag) ?? null
  }

  async function findDraft(tag) {
    const release = await findRelease(tag)
    if (release && !release.draft) {
      throw new Error(`${tag} is already published: ${release.html_url}`)
    }
    return release
  }

  async function getRelease(tag) {
    return findRelease(tag)
  }

  async function dispatchWorkflow(workflow, ref, inputs) {
    await request('POST', `/actions/workflows/${workflow}/dispatches`, { ref, inputs })
  }

  async function listWorkflowRuns(workflow, query = {}) {
    const search = new URLSearchParams({ per_page: '30', ...query })
    const listing = await request('GET', `/actions/workflows/${workflow}/runs?${search}`)
    return listing?.workflow_runs ?? []
  }

  async function getWorkflowRun(runId) {
    return request('GET', `/actions/runs/${runId}`)
  }

  async function rerunFailedJobs(runId) {
    await request('POST', `/actions/runs/${runId}/rerun-failed-jobs`)
  }

  async function listRunJobs(runId) {
    const listing = await request('GET', `/actions/runs/${runId}/jobs?per_page=100`)
    return listing?.jobs ?? []
  }

  async function prepareDraft({ tag, name, body, commit, prerelease = false }) {
    const fields = { tag_name: tag, target_commitish: commit, name, body, draft: true, prerelease }
    const existing = await findDraft(tag)
    if (!existing) {
      return request('POST', '/releases', fields)
    }
    for (const asset of existing.assets) {
      await request('DELETE', `/releases/assets/${asset.id}`)
    }
    return request('PATCH', `/releases/${existing.id}`, fields)
  }

  async function uploadAsset(release, asset) {
    const url = `${release.upload_url.split('{')[0]}?name=${encodeURIComponent(asset.name)}`
    const uploaded = await uploadWithCurl({ url, filePath: asset.path, token })
    const hasWrongSize = uploaded.size !== asset.size
    const hasWrongDigest = Boolean(uploaded.digest) && uploaded.digest !== `sha256:${asset.sha256}`
    if (uploaded.state !== 'uploaded' || hasWrongSize || hasWrongDigest) {
      throw new Error(`GitHub received a damaged copy of ${asset.name}: run the release again with --reuse-build`)
    }
  }

  function publishDraft(release, { prerelease = false } = {}) {
    const fields = { draft: false, prerelease }
    if (!prerelease) {
      fields.make_latest = 'true'
    }
    return request('PATCH', `/releases/${release.id}`, fields)
  }

  async function findLatestRun(workflow, commit, branch) {
    const query = `head_sha=${commit}&branch=${branch}&per_page=20`
    const listing = await request('GET', `/actions/workflows/${workflow}/runs?${query}`)
    return listing?.workflow_runs.find((candidate) => candidate.head_sha === commit && candidate.head_branch === branch)
  }

  async function waitForWorkflowRun({
    workflow,
    commit,
    branch = 'main',
    pollMs = RUN_POLL_MS,
    timeoutMs = RUN_TIMEOUT_MS,
    onWait
  }) {
    const deadline = Date.now() + timeoutMs
    let isAnnounced = false
    for (;;) {
      const run = await findLatestRun(workflow, commit, branch)
      if (!run) {
        throw new Error(
          `there is no ${workflow} run for ${commit.slice(0, 7)} on ${branch}: while ${branch} is at this commit, start it with "Run workflow" at https://github.com/${repository}/actions/workflows/${workflow}`
        )
      }
      if (run.status === 'completed') {
        if (run.conclusion !== 'success') {
          throw new Error(`the ${workflow} run ended with ${run.conclusion}: ${run.html_url}`)
        }
        return run
      }
      if (Date.now() >= deadline) {
        throw new Error(`the ${workflow} run is still ${run.status}: ${run.html_url}`)
      }
      if (!isAnnounced) {
        onWait?.(run)
        isAnnounced = true
      }
      await new Promise((resolve) => setTimeout(resolve, pollMs))
    }
  }

  async function downloadRunArtifact(run, name, filePath) {
    const listing = await request('GET', `/actions/runs/${run.id}/artifacts?per_page=100`)
    const [artifact] = listing.artifacts.filter((candidate) => candidate.name === name).sort((left, right) => right.id - left.id)
    if (!artifact || artifact.expired) {
      throw new Error(`the ${name} files of ${run.html_url} are gone: run the workflow again`)
    }
    const url = `${apiUrl}/repos/${repository}/actions/artifacts/${artifact.id}/zip`
    await downloadWithCurl({ url, filePath, token })
    if (artifact.digest !== `sha256:${describeFile(filePath).sha256}`) {
      throw new Error(`the download of ${name} is damaged: run the release again`)
    }
  }

  async function waitForRun({ runId, pollMs = RUN_POLL_MS, timeoutMs = RUN_TIMEOUT_MS, onWait }) {
    const deadline = Date.now() + timeoutMs
    let isAnnounced = false
    for (;;) {
      const run = await getWorkflowRun(runId)
      if (run.status === 'completed') {
        if (run.conclusion !== 'success') {
          throw new Error(`the workflow run ended with ${run.conclusion}: ${run.html_url}`)
        }
        return run
      }
      if (Date.now() >= deadline) {
        throw new Error(`the workflow run is still ${run.status}: ${run.html_url}`)
      }
      if (!isAnnounced) {
        onWait?.(run)
        isAnnounced = true
      }
      await new Promise((resolve) => setTimeout(resolve, pollMs))
    }
  }

  return {
    assertCanPublish,
    prepareDraft,
    uploadAsset,
    publishDraft,
    waitForWorkflowRun,
    waitForRun,
    downloadRunArtifact,
    getRelease,
    dispatchWorkflow,
    listWorkflowRuns,
    getWorkflowRun,
    rerunFailedJobs,
    listRunJobs
  }
}
