import { spawn } from 'node:child_process'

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

  async function assertCanPublish(tag, commit) {
    const repositoryInfo = await request('GET', '')
    const isReadOnly = repositoryInfo?.permissions && !repositoryInfo.permissions.push
    if (!repositoryInfo || isReadOnly) {
      throw new Error(`GITHUB_TOKEN cannot write to ${repository}`)
    }
    const main = await request('GET', '/commits/main')
    if (main?.sha !== commit) {
      throw new Error(
        `this copy is at ${commit.slice(0, 7)} but main on GitHub is at ${main?.sha.slice(0, 7)}: push the release commit, then run "git fetch origin && git reset --mixed origin/main" here`
      )
    }
    if (await request('GET', `/git/ref/tags/${tag}`)) {
      const tagged = await request('GET', `/commits/${tag}`)
      if (tagged?.sha !== commit) {
        throw new Error(`tag ${tag} already exists on another commit`)
      }
    }
    await findDraft(tag)
  }

  async function findDraft(tag) {
    const releases = await request('GET', '/releases?per_page=100')
    const release = releases.find((candidate) => candidate.tag_name === tag)
    if (release && !release.draft) {
      throw new Error(`${tag} is already published: ${release.html_url}`)
    }
    return release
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

  return { assertCanPublish, prepareDraft, uploadAsset, publishDraft }
}
