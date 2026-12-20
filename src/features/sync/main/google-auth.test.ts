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

  it('builds the authorization URL with PKCE, scopes and offline access', () => {
    const url = new URL(
      buildAuthUrl({
        clientId: 'cid',
        redirectUri: 'http://127.0.0.1:1234/callback',
        codeChallenge: 'chall',
        state: 'st'
      })
    )
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth')
    expect(url.searchParams.get('client_id')).toBe('cid')
    expect(url.searchParams.get('redirect_uri')).toBe('http://127.0.0.1:1234/callback')
    expect(url.searchParams.get('response_type')).toBe('code')
    expect(url.searchParams.get('code_challenge_method')).toBe('S256')
    expect(url.searchParams.get('code_challenge')).toBe('chall')
    expect(url.searchParams.get('state')).toBe('st')
    expect(url.searchParams.get('access_type')).toBe('offline')
    expect(url.searchParams.get('prompt')).toBe('consent')
    expect(url.searchParams.get('scope')).toContain('https://www.googleapis.com/auth/drive.file')
    expect(url.searchParams.get('scope')).toContain('openid')
    expect(url.searchParams.get('scope')).toContain('email')
    expect(url.searchParams.get('scope')).toContain('profile')
  })

  it('exchanges a code without a client secret', async () => {
    const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
      expect(String(init?.body)).toContain('grant_type=authorization_code')
      expect(String(init?.body)).toContain('code_verifier=verifier')
      expect(String(init?.body)).not.toContain('client_secret')
      return jsonResponse({ access_token: 'access', refresh_token: 'refresh', expires_in: 3600 })
    })
    const tokens = await exchangeCode({
      clientId: 'cid',
      code: 'code-1',
      redirectUri: 'http://127.0.0.1:1234/callback',
      verifier: 'verifier',
      now: 1000,
      fetchImpl: fetchImpl as unknown as typeof fetch
    })
    expect(tokens).toEqual({ accessToken: 'access', refreshToken: 'refresh', expiresAt: 1000 + 3600 * 1000 })
  })

  it('sends the client secret when configured', async () => {
    const exchangeFetch = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = new URLSearchParams(String(init?.body))
      expect(body.get('client_secret')).toBe('secret-1')
      expect(body.get('grant_type')).toBe('authorization_code')
      return jsonResponse({ access_token: 'access', refresh_token: 'refresh', expires_in: 3600 })
    })
    await exchangeCode({
      clientId: 'cid',
      clientSecret: 'secret-1',
      code: 'code-1',
      redirectUri: 'http://127.0.0.1:1234/callback',
      verifier: 'verifier',
      now: 1000,
      fetchImpl: exchangeFetch as unknown as typeof fetch
    })

    const refreshFetch = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = new URLSearchParams(String(init?.body))
      expect(body.get('client_secret')).toBe('secret-1')
      expect(body.get('grant_type')).toBe('refresh_token')
      return jsonResponse({ access_token: 'new-access', expires_in: 3600 })
    })
    await refreshAccessToken({
      clientId: 'cid',
      clientSecret: 'secret-1',
      refreshToken: 'refresh',
      now: 1000,
      fetchImpl: refreshFetch as unknown as typeof fetch
    })
  })

  it('refreshes tokens and maps invalid_grant to an expired session', async () => {
    const okFetch = vi.fn(async () => jsonResponse({ access_token: 'new-access', expires_in: 3600 }))
    const refreshed = await refreshAccessToken({
      clientId: 'cid',
      refreshToken: 'refresh',
      now: 1000,
      fetchImpl: okFetch as unknown as typeof fetch
    })
    expect(refreshed.accessToken).toBe('new-access')
    expect(refreshed.refreshToken).toBe('refresh')
    expect(refreshed.expiresAt).toBe(1000 + 3600 * 1000)

    const expiredFetch = vi.fn(async () => jsonResponse({ error: 'invalid_grant' }, 400))
    await expect(
      refreshAccessToken({
        clientId: 'cid',
        refreshToken: 'refresh',
        now: 1000,
        fetchImpl: expiredFetch as unknown as typeof fetch
      })
    ).rejects.toBeInstanceOf(OAuthExpiredError)

    await expect(
      refreshAccessToken({
        clientId: 'cid',
        refreshToken: '',
        now: 1000,
        fetchImpl: okFetch as unknown as typeof fetch
      })
    ).rejects.toBeInstanceOf(OAuthExpiredError)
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
