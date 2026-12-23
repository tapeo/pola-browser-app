import { describe, expect, it } from 'vitest'

import { registrableSite } from './site'

describe('registrableSite', () => {
  it('reduces subdomains to the registrable domain', () => {
    expect(registrableSite('https://mail.google.com/inbox')).toBe('google.com')
    expect(registrableSite('https://www.bbc.co.uk/news')).toBe('bbc.co.uk')
    expect(registrableSite('https://example.com.')).toBe('example.com')
  })

  it('treats private suffixes like Chromium does', () => {
    expect(registrableSite('https://alice.github.io/page')).toBe('alice.github.io')
  })

  it('keeps the host for localhost and IP addresses', () => {
    expect(registrableSite('http://localhost:3000/a')).toBe('localhost')
    expect(registrableSite('http://127.0.0.1:8080/a')).toBe('127.0.0.1')
    expect(registrableSite('http://[::1]:8080/a')).toBe('[::1]')
  })

  it('returns nothing for pages that are not web pages', () => {
    expect(registrableSite('file:///tmp/a.html')).toBe('')
    expect(registrableSite('about:blank')).toBe('')
    expect(registrableSite('')).toBe('')
  })
})
