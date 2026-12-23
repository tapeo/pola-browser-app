import { createHash, randomBytes } from 'node:crypto'
import { AUTH_EXPIRY_BUFFER_MS } from '../shared/config'

export type FetchLike = typeof fetch

export interface TokenSet {
  accessToken: string
  refreshToken: string
  expiresAt: number
}

export interface AuthProfile {
  name: string
  email: string
  picture: string
}

export class OAuthError extends Error {
  code: string
  constructor(message: string, code = 'oauth_error') {
    super(message)
    this.name = 'OAuthError'
    this.code = code
  }
}

export class OAuthExpiredError extends OAuthError {
  constructor(message = 'Google sign-in expired') {
    super(message, 'invalid_grant')
    this.name = 'OAuthExpiredError'
  }
}

const TOKEN_TIMEOUT_MS = 15000

export function base64Url(buffer: Buffer): string {
  return buffer.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function createPkce(): { verifier: string; challenge: string } {
  const verifier = base64Url(randomBytes(48))
  const challenge = base64Url(createHash('sha256').update(verifier).digest())
  return { verifier, challenge }
}

export function createState(): string {
  return base64Url(randomBytes(32))
}

export function buildAuthUrl(options: {
  authUrl: string
  redirectUri: string
  codeChallenge: string
  state: string
}): string {
  const params = new URLSearchParams({
    redirect_uri: options.redirectUri,
    code_challenge: options.codeChallenge,
    state: options.state
  })
  return `${options.authUrl}/authorize?${params.toString()}`
}

interface RawTokenResponse {
  access_token?: string
  refresh_token?: string
  expires_in?: number
  error?: string
}

async function parseTokenResponse(response: Response): Promise<RawTokenResponse> {
  let data: RawTokenResponse = {}
  try {
    data = (await response.json()) as RawTokenResponse
  } catch {
    data = {}
  }
  if (!response.ok) {
    if (data.error === 'invalid_grant') {
      throw new OAuthExpiredError()
    }
    throw new OAuthError(`Google token request failed (${response.status})`, 'auth_unavailable')
  }
  return data
}

async function requestToken(
  authUrl: string,
  params: Record<string, string>,
  fetchImpl: FetchLike
): Promise<RawTokenResponse & { access_token: string }> {
  const response = await fetchImpl(`${authUrl}/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString(),
    signal: AbortSignal.timeout(TOKEN_TIMEOUT_MS)
  })
  const data = await parseTokenResponse(response)
  if (!data.access_token) {
    throw new OAuthError('Google token response has no access token')
  }
  return { ...data, access_token: data.access_token }
}

function expiryTime(expiresIn: number | undefined, now: number): number {
  const seconds = Number(expiresIn ?? 3600)
  if (!Number.isFinite(seconds)) {
    return now + 3600 * 1000
  }
  return now + seconds * 1000
}

export async function exchangeCode(options: {
  authUrl: string
  code: string
  redirectUri: string
  verifier: string
  now: number
  fetchImpl: FetchLike
}): Promise<TokenSet> {
  const data = await requestToken(
    options.authUrl,
    {
      grant_type: 'authorization_code',
      code: options.code,
      redirect_uri: options.redirectUri,
      code_verifier: options.verifier
    },
    options.fetchImpl
  )
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? '',
    expiresAt: expiryTime(data.expires_in, options.now)
  }
}

export async function refreshAccessToken(options: {
  authUrl: string
  refreshToken: string
  now: number
  fetchImpl: FetchLike
}): Promise<TokenSet> {
  if (!options.refreshToken) {
    throw new OAuthExpiredError('No refresh token available')
  }
  const data = await requestToken(
    options.authUrl,
    { grant_type: 'refresh_token', refresh_token: options.refreshToken },
    options.fetchImpl
  )
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? options.refreshToken,
    expiresAt: expiryTime(data.expires_in, options.now)
  }
}

export async function fetchUserInfo(accessToken: string, fetchImpl: FetchLike): Promise<AuthProfile> {
  const response = await fetchImpl('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(TOKEN_TIMEOUT_MS)
  })
  if (!response.ok) {
    throw new OAuthError(`Google profile request failed (${response.status})`)
  }
  const data = (await response.json()) as { name?: string; email?: string; picture?: string }
  return {
    name: data.name ?? '',
    email: data.email ?? '',
    picture: data.picture ?? ''
  }
}

export async function revokeToken(token: string, fetchImpl: FetchLike): Promise<void> {
  try {
    await fetchImpl('https://oauth2.googleapis.com/revoke', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token }).toString(),
      signal: AbortSignal.timeout(TOKEN_TIMEOUT_MS)
    })
  } catch {
    // best effort
  }
}

export function isExpiringSoon(expiresAt: number, now: number, bufferMs = AUTH_EXPIRY_BUFFER_MS): boolean {
  return now >= expiresAt - bufferMs
}
