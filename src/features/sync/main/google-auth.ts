import { createHash, randomBytes } from 'node:crypto'
import { AUTH_EXPIRY_BUFFER_MS, GOOGLE_SCOPES } from '../shared/config'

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
  clientId: string
  redirectUri: string
  codeChallenge: string
  state: string
  scopes?: string[]
}): string {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: options.clientId,
    redirect_uri: options.redirectUri,
    scope: (options.scopes ?? GOOGLE_SCOPES).join(' '),
    code_challenge: options.codeChallenge,
    code_challenge_method: 'S256',
    state: options.state,
    access_type: 'offline',
    prompt: 'consent'
  })
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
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
    throw new OAuthError(`Google token request failed (${response.status})`)
  }
  return data
}

function tokenRequestBody(params: Record<string, string>, clientSecret?: string): string {
  const body = new URLSearchParams(params)
  if (clientSecret) {
    body.set('client_secret', clientSecret)
  }
  return body.toString()
}

export async function exchangeCode(options: {
  clientId: string
  clientSecret?: string
  code: string
  redirectUri: string
  verifier: string
  now: number
  fetchImpl: FetchLike
}): Promise<TokenSet> {
  const response = await options.fetchImpl('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: tokenRequestBody(
      {
        client_id: options.clientId,
        code: options.code,
        redirect_uri: options.redirectUri,
        grant_type: 'authorization_code',
        code_verifier: options.verifier
      },
      options.clientSecret
    ),
    signal: AbortSignal.timeout(TOKEN_TIMEOUT_MS)
  })
  const data = await parseTokenResponse(response)
  if (!data.access_token) {
    throw new OAuthError('Google token response has no access token')
  }
  const expiresIn = Number(data.expires_in ?? 3600)
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? '',
    expiresAt: options.now + (Number.isFinite(expiresIn) ? expiresIn : 3600) * 1000
  }
}

export async function refreshAccessToken(options: {
  clientId: string
  clientSecret?: string
  refreshToken: string
  now: number
  fetchImpl: FetchLike
}): Promise<TokenSet> {
  if (!options.refreshToken) {
    throw new OAuthExpiredError('No refresh token available')
  }
  const response = await options.fetchImpl('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: tokenRequestBody(
      {
        client_id: options.clientId,
        refresh_token: options.refreshToken,
        grant_type: 'refresh_token'
      },
      options.clientSecret
    ),
    signal: AbortSignal.timeout(TOKEN_TIMEOUT_MS)
  })
  const data = await parseTokenResponse(response)
  if (!data.access_token) {
    throw new OAuthError('Google token response has no access token')
  }
  const expiresIn = Number(data.expires_in ?? 3600)
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? options.refreshToken,
    expiresAt: options.now + (Number.isFinite(expiresIn) ? expiresIn : 3600) * 1000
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
