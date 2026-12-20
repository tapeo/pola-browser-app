// Google OAuth client id and secret are provided by the environment at build or runtime.
// See docs/building.md for the Google Cloud setup used by Cloud Sync.

declare const __POLA_GOOGLE_CLIENT_SECRET__: string | undefined

const builtinClientSecret =
  typeof __POLA_GOOGLE_CLIENT_SECRET__ === 'string' ? __POLA_GOOGLE_CLIENT_SECRET__.trim() : ''

export const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'openid',
  'email',
  'profile'
]

export const AUTH_TIMEOUT_MS = 120000
export const AUTH_EXPIRY_BUFFER_MS = 5 * 60 * 1000

export function resolveClientId(env: Record<string, string | undefined>): string {
  return (env.POLA_GOOGLE_CLIENT_ID ?? '').trim()
}

export function resolveClientSecret(env: Record<string, string | undefined>): string {
  const override = (env.POLA_GOOGLE_CLIENT_SECRET ?? '').trim()
  return override || builtinClientSecret
}
