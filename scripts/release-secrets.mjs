const API_URL = 'https://api.github.com'
const ENVIRONMENT = 'release'

export function createSecretsClient({ repository, token, apiUrl = API_URL }) {
  async function request(method, route, body, headers = {}) {
    const requestHeaders = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'pola-release-setup',
      'X-GitHub-Api-Version': '2022-11-28',
      Authorization: `Bearer ${token}`,
      ...headers
    }
    if (body && !headers['Content-Type']) {
      requestHeaders['Content-Type'] = 'application/json'
    }
    const response = await fetch(`${apiUrl}/repos/${repository}${route}`, {
      method,
      headers: requestHeaders,
      body: body && JSON.stringify(body)
    })
    if (!response.ok) {
      throw new Error(`GitHub answered ${response.status} to ${method} ${route}: ${await response.text()}`)
    }
    if (response.status === 204) {
      return null
    }
    return response.json()
  }

  async function getEncryptionKey() {
    return request('GET', `/environments/${ENVIRONMENT}/secrets/public-key`)
  }

  async function sealSecret(value, keyBase64) {
    const sodiumModule = await import('libsodium-wrappers')
    const sodium = sodiumModule.default ?? sodiumModule
    await sodium.ready
    const publicKey = sodium.from_base64(keyBase64, sodium.base64_variants.ORIGINAL)
    const sealed = sodium.crypto_box_seal(value, publicKey)
    return Buffer.from(sealed).toString('base64')
  }

  async function setEnvironmentSecret(name, value) {
    const { key, key_id: keyId } = await getEncryptionKey()
    const encryptedValue = await sealSecret(value, key)
    await request('PUT', `/environments/${ENVIRONMENT}/secrets/${name}`, {
      encrypted_value: encryptedValue,
      key_id: keyId
    })
  }

  async function getEnvironment() {
    return request('GET', `/environments/${ENVIRONMENT}`)
  }

  async function removeRequiredReviewers() {
    const environment = await getEnvironment()
    const policy = environment.deployment_branch_policy ?? {
      protected_branches: false,
      custom_branch_policies: true
    }
    await request('PUT', `/environments/${ENVIRONMENT}`, {
      reviewers: [],
      prevent_self_review: false,
      deployment_branch_policy: policy
    })
  }

  async function ensureMainBranchPolicy() {
    const listing = await request('GET', `/environments/${ENVIRONMENT}/deployment-branch-policies?per_page=30`)
    const exists = listing.branch_policies.some((policy) => policy.name === 'main' && policy.type === 'branch')
    if (exists) {
      return
    }
    await request('POST', `/environments/${ENVIRONMENT}/deployment-branch-policies`, {
      name: 'main',
      type: 'branch'
    })
  }

  async function listEnvironmentSecrets() {
    const listing = await request('GET', `/environments/${ENVIRONMENT}/secrets?per_page=100`)
    return listing.secrets.map((secret) => secret.name)
  }

  return {
    setEnvironmentSecret,
    removeRequiredReviewers,
    ensureMainBranchPolicy,
    listEnvironmentSecrets,
    getEnvironment
  }
}
