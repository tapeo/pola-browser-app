declare const __POLA_SYNC_AUTH_URL__: string | undefined

const builtinSyncAuthUrl = typeof __POLA_SYNC_AUTH_URL__ === 'string' ? __POLA_SYNC_AUTH_URL__ : ''

export const AUTH_TIMEOUT_MS = 120000
export const AUTH_EXPIRY_BUFFER_MS = 5 * 60 * 1000

function isAllowedAuthUrl(value: string): boolean {
  if (!URL.canParse(value)) {
    return false
  }
  const url = new URL(value)
  if (url.username || url.password || url.search || url.hash) {
    return false
  }
  return url.protocol === 'https:' || (url.protocol === 'http:' && url.hostname === '127.0.0.1')
}

export function resolveSyncAuthUrl(
  env: Record<string, string | undefined>,
  allowEnvOverride: boolean,
  builtin = builtinSyncAuthUrl
): string {
  let value = builtin.trim()
  const override = (env.POLA_SYNC_AUTH_URL ?? '').trim()
  if (allowEnvOverride && override) {
    value = override
  }
  if (!isAllowedAuthUrl(value)) {
    return ''
  }
  return value.replace(/\/+$/, '')
}
