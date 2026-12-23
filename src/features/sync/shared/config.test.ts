import { describe, expect, it } from 'vitest'
import { resolveSyncAuthUrl } from './config'

const BUILTIN = 'https://polabrowser.com/api/oauth/google'

describe('sync sign-in service address', () => {
  it('uses the address baked into the build, without a trailing slash', () => {
    expect(resolveSyncAuthUrl({}, false, `${BUILTIN}/`)).toBe(BUILTIN)
    expect(resolveSyncAuthUrl({}, false, '')).toBe('')
  })

  it('accepts HTTPS, or HTTP on the loopback address only', () => {
    expect(resolveSyncAuthUrl({}, false, 'http://127.0.0.1:3000/api/oauth/google')).toBe(
      'http://127.0.0.1:3000/api/oauth/google'
    )
    for (const url of [
      'http://polabrowser.com/api/oauth/google',
      'http://localhost:3000/api/oauth/google',
      'ftp://polabrowser.com/api',
      'https://user:password@polabrowser.com/api',
      `${BUILTIN}?next=1`,
      'not a url'
    ]) {
      expect(resolveSyncAuthUrl({}, false, url), url).toBe('')
    }
  })

  it('lets the environment override the build only when allowed', () => {
    const env = { POLA_SYNC_AUTH_URL: 'https://other.example/auth' }
    expect(resolveSyncAuthUrl(env, true, BUILTIN)).toBe('https://other.example/auth')
    expect(resolveSyncAuthUrl(env, false, BUILTIN)).toBe(BUILTIN)
  })
})
