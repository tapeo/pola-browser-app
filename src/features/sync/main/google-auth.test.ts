import { createHash } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import {
  buildAuthUrl,
  createPkce,
  createState,
  exchangeCode,
  fetchUserInfo,
  isExpiringSoon,
  OAuthExpiredError,
  refreshAccessToken,
  revokeToken
} from './google-auth'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

const AUTH_URL = 'https://polabrowser.com/api/oauth/google'

describe('Google auth', () => {
  it('builds PKCE S256 pairs and random state', () => {
    const { verifier, challenge } = createPkce()
    expect(verifier.length).toBeGreaterThanOrEqual(43)
    const expected = createHash('sha256')
      .update(verifier)
      .digest('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '')
    expect(challenge).toBe(expected)
    expect(createState()).not.toBe(createState())
  })

  it('opens the sign-in service without any Google credential', () => {
    const url = new URL(
      buildAuthUrl({
        authUrl: AUTH_URL,
        redirectUri: 'http://127.0.0.1:1234/callback',
        codeChallenge: 'chall',
        state: 'st'
      })
    )
    expect(url.origin + url.pathname).toBe(`${AUTH_URL}/authorize`)
    expect(Object.fromEntries(url.searchParams)).toEqual({
      redirect_uri: 'http://127.0.0.1:1234/callback',
      code_challenge: 'chall',
      state: 'st'
    })
  })

  it('exchanges a code and refreshes tokens through the sign-in service', async () => {
    const requests: Array<{ url: string; form: Record<string, string> }> = []
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      requests.push({ url, form: Object.fromEntries(new URLSearchParams(String(init?.body))) })
      if (requests.length === 1) {
        return jsonResponse({ access_token: 'access', refresh_token: 'refresh', expires_in: 3600 })
      }
      return jsonResponse({ access_token: 'new-access', expires_in: 3600 })
    })
    const tokens = await exchangeCode({
      authUrl: AUTH_URL,
      code: 'code-1',
      redirectUri: 'http://127.0.0.1:1234/callback',
      verifier: 'verifier',
      now: 1000,
      fetchImpl: fetchImpl as unknown as typeof fetch
    })
    expect(tokens).toEqual({ accessToken: 'access', refreshToken: 'refresh', expiresAt: 1000 + 3600 * 1000 })
    const refreshed = await refreshAccessToken({
      authUrl: AUTH_URL,
      refreshToken: 'refresh',
      now: 1000,
      fetchImpl: fetchImpl as unknown as typeof fetch
    })
    expect(refreshed).toEqual({ accessToken: 'new-access', refreshToken: 'refresh', expiresAt: 1000 + 3600 * 1000 })
    expect(requests).toEqual([
      {
        url: `${AUTH_URL}/token`,
        form: {
          grant_type: 'authorization_code',
          code: 'code-1',
          redirect_uri: 'http://127.0.0.1:1234/callback',
          code_verifier: 'verifier'
        }
      },
      { url: `${AUTH_URL}/token`, form: { grant_type: 'refresh_token', refresh_token: 'refresh' } }
    ])
  })

  it('ends the session only on invalid_grant', async () => {
    const refresh = (response: Response, refreshToken = 'refresh') =>
      refreshAccessToken({
        authUrl: AUTH_URL,
        refreshToken,
        now: 1000,
        fetchImpl: (async () => response) as typeof fetch
      })

    await expect(refresh(jsonResponse({ error: 'invalid_grant' }, 400))).rejects.toBeInstanceOf(OAuthExpiredError)
    await expect(refresh(jsonResponse({ access_token: 'a' }), '')).rejects.toBeInstanceOf(OAuthExpiredError)
    for (const status of [429, 502, 503]) {
      const failure = refresh(new Response('unavailable', { status }))
      await expect(failure).rejects.toMatchObject({ name: 'OAuthError', code: 'auth_unavailable' })
    }
  })

  it('reads the profile and revokes tokens best-effort', async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (url.includes('userinfo')) {
        return jsonResponse({ name: 'Test User', email: 'test@example.com', picture: 'https://pic' })
      }
      return jsonResponse({})
    })
    const profile = await fetchUserInfo('access', fetchImpl as unknown as typeof fetch)
    expect(profile).toEqual({ name: 'Test User', email: 'test@example.com', picture: 'https://pic' })
    await expect(revokeToken('refresh', fetchImpl as unknown as typeof fetch)).resolves.toBeUndefined()
    const failing = vi.fn(async () => {
      throw new Error('offline')
    })
    await expect(revokeToken('refresh', failing as unknown as typeof fetch)).resolves.toBeUndefined()
  })

  it('refreshes five minutes before expiry', () => {
    expect(isExpiringSoon(1000 + 4 * 60 * 1000, 1000)).toBe(true)
    expect(isExpiringSoon(1000 + 6 * 60 * 1000, 1000)).toBe(false)
  })
})
