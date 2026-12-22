import { describe, expect, it } from 'vitest'
import { isOtherHost, isOtherSite, previewableUrl, registrableDomain } from './domain'

describe('link preview domain rules', () => {
  it('accepts only http and https URLs', () => {
    expect(previewableUrl('https://example.com/a')).toBe(true)
    expect(previewableUrl('http://localhost:3000/a')).toBe(true)
    expect(previewableUrl('about:blank')).toBe(false)
    expect(previewableUrl('file:///tmp/a.html')).toBe(false)
    expect(previewableUrl('javascript:alert(1)')).toBe(false)
  })

  it('compares registrable domains for same-tab links', () => {
    expect(registrableDomain('https://app.foo.com/x')).toBe('foo.com')
    expect(isOtherSite('https://app.foo.com/a', 'https://login.foo.com/b')).toBe(false)
    expect(isOtherSite('https://foo.com/a', 'https://bar.com/b')).toBe(true)
    expect(isOtherSite('https://www.foo.co.uk/a', 'https://bar.co.uk/b')).toBe(true)
    expect(isOtherSite('http://127.0.0.1:3000/a', 'http://localhost:3000/b')).toBe(true)
  })

  it('compares hosts strictly for links that open a new tab', () => {
    expect(isOtherHost('https://foo.com/a', 'https://www.foo.com/b')).toBe(false)
    expect(isOtherHost('https://app.foo.com/a', 'https://login.foo.com/b')).toBe(true)
  })
})
