const SENSITIVE_PARAMS = new Set([
  'token',
  'access_token',
  'id_token',
  'code',
  'auth',
  'key',
  'api_key',
  'apikey',
  'secret',
  'password',
  'passwd',
  'session',
  'sig'
])

const TRACKING_PARAMS = new Set(['fbclid', 'gclid', 'mc_cid', 'mc_eid', 'ref_src'])

export const MAX_URL_LENGTH = 512
export const MAX_TITLE_LENGTH = 200
export const MAX_QUERY_LENGTH = 200

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

export function normalizeUrl(raw: string): string | null {
  if (!raw || raw.length > MAX_URL_LENGTH) {
    return null
  }
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return null
  }
  if (url.username || url.password) {
    return null
  }
  const keys = [...url.searchParams.keys()]
  for (const key of keys) {
    if (SENSITIVE_PARAMS.has(key.toLowerCase())) {
      return null
    }
  }
  for (const key of keys) {
    const lower = key.toLowerCase()
    if (TRACKING_PARAMS.has(lower) || lower.startsWith('utm_')) {
      url.searchParams.delete(key)
    }
  }
  url.hash = ''
  url.hostname = url.hostname.toLowerCase()
  if (url.pathname === '/' && !url.search) {
    return `${url.protocol}//${url.host}/`
  }
  return url.toString()
}

export function hostOf(raw: string): string {
  try {
    return new URL(raw).hostname.toLowerCase()
  } catch {
    return ''
  }
}

export function originOf(raw: string): string {
  try {
    return new URL(raw).origin.toLowerCase()
  } catch {
    return ''
  }
}

export function cleanTitle(value: string): string {
  return value.trim().replace(/\s+/g, ' ').slice(0, MAX_TITLE_LENGTH)
}

export function normalizeQuery(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, MAX_QUERY_LENGTH)
}

export function queryKey(raw: string): string {
  return normalizeText(normalizeQuery(raw))
}
