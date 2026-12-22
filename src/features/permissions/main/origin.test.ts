import { describe, expect, it } from 'vitest'

import { resolvePermissionOrigin } from './origin'

describe('resolvePermissionOrigin', () => {
  it('prefers the security origin and normalizes the origin', () => {
    const origin = resolvePermissionOrigin(
      {
        securityOrigin: 'https://meet.google.com/abc?x=1',
        requestingUrl: 'https://other.example.com/page'
      },
      'https://requesting.example.com/',
      'https://fallback.example.com/'
    )
    expect(origin).toBe('https://meet.google.com')
  })

  it('falls back to the requesting url, requesting origin and page url', () => {
    expect(resolvePermissionOrigin({ requestingUrl: 'http://localhost:3000/page' }, 'https://ignored.example.com/')).toBe(
      'http://localhost:3000'
    )
    expect(resolvePermissionOrigin(undefined, 'http://127.0.0.1:5173/')).toBe('http://127.0.0.1:5173')
    expect(resolvePermissionOrigin(undefined, undefined, 'https://fallback.example.com/page')).toBe(
      'https://fallback.example.com'
    )
  })

  it('ignores opaque and non-web origins', () => {
    expect(resolvePermissionOrigin({ securityOrigin: 'null', requestingUrl: 'about:blank' })).toBe('')
    expect(resolvePermissionOrigin({ securityOrigin: 'file:///tmp/index.html' })).toBe('')
    expect(resolvePermissionOrigin(undefined)).toBe('')
  })
})
