import { describe, expect, it } from 'vitest'
import type { PasswordEntry } from './types'
import {
  entryMatchesPage,
  isSiteBlocked,
  sameSiteUrls,
  suggestEntries
} from './match'

function entry(overrides: Partial<PasswordEntry>): PasswordEntry {
  return {
    id: 'id',
    site: 'example.com',
    url: 'https://example.com',
    username: 'user',
    password: 'secret',
    profileId: null,
    secured: true,
    createdAt: 1,
    updatedAt: 1,
    lastUsedAt: 1,
    ...overrides
  }
}

describe('password site matching', () => {
  it('prefers the exact host and then the same registrable domain', () => {
    const entries = [
      entry({ id: 'domain-old', site: 'accounts.example.com', url: 'https://accounts.example.com', lastUsedAt: 10 }),
      entry({ id: 'exact-old', site: 'example.com', url: 'https://example.com', lastUsedAt: 20 }),
      entry({ id: 'exact-new', site: 'example.com', url: 'https://example.com', lastUsedAt: 30 }),
      entry({ id: 'other', site: 'other.org', url: 'https://other.org', lastUsedAt: 40 })
    ]
    const result = suggestEntries(entries, 'https://example.com/login')
    expect(result.map((item) => item.id)).toEqual(['exact-new', 'exact-old', 'domain-old'])
    expect(entryMatchesPage(entries[0], 'https://example.com')).toBe('domain')
  })

  it('never suggests a login saved on https to an http page', () => {
    const entries = [
      entry({ id: 'secure', secured: true }),
      entry({ id: 'plain', secured: false, url: 'http://example.com' })
    ]
    expect(suggestEntries(entries, 'http://example.com').map((item) => item.id)).toEqual(['plain'])
    expect(suggestEntries(entries, 'https://example.com').map((item) => item.id)).toEqual(['secure', 'plain'])
  })

  it('does not suggest a password saved on another private suffix host', () => {
    const entries = [
      entry({ id: 'mario', site: 'mario.github.io', url: 'https://mario.github.io', lastUsedAt: 1 })
    ]
    expect(suggestEntries(entries, 'https://truffa.github.io/login')).toEqual([])
    expect(entryMatchesPage(entries[0], 'https://truffa.github.io')).toBeNull()
    expect(entryMatchesPage(entries[0], 'https://mario.github.io/login')).toBe('exact')
    expect(sameSiteUrls('https://mario.github.io', 'https://truffa.github.io')).toBe(false)
    expect(sameSiteUrls('https://mario.github.io', 'https://mario.github.io/login')).toBe(true)
  })

  it('allows iframes only on the same site', () => {
    expect(sameSiteUrls('https://www.example.com/page', 'https://login.example.com/frame')).toBe(true)
    expect(sameSiteUrls('https://example.com', 'https://example.org')).toBe(false)
    expect(sameSiteUrls('https://example.com', 'about:blank')).toBe(false)
  })

  it('blocks a site ignoring a leading www', () => {
    expect(isSiteBlocked(['example.com'], 'https://www.example.com/login')).toBe(true)
    expect(isSiteBlocked(['www.example.com'], 'https://example.com/login')).toBe(true)
    expect(isSiteBlocked(['example.com'], 'https://other.com')).toBe(false)
  })
})
