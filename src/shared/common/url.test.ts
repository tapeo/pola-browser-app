import { describe, expect, it } from 'vitest'
import { displayUrl, resolveInput, searchHomeUrl, siteLabel } from '@/shared/common/url'

describe('resolveInput', () => {
  it('keeps urls with scheme', () => {
    expect(resolveInput('https://example.com/a', 'google', '')).toBe('https://example.com/a')
    expect(resolveInput('about:blank', 'google', '')).toBe('about:blank')
  })
  it('adds https to hosts', () => {
    expect(resolveInput('example.com/path', 'google', '')).toBe('https://example.com/path')
  })
  it('adds http to localhost', () => {
    expect(resolveInput('localhost:3000', 'google', '')).toBe('http://localhost:3000')
  })
  it('searches plain text', () => {
    expect(resolveInput('pola browser', 'duckduckgo', '')).toBe('https://duckduckgo.com/?q=pola%20browser')
    expect(resolveInput('ciao mondo', 'custom', 'https://s.example/?q=%s')).toBe('https://s.example/?q=ciao%20mondo')
  })
  it('returns null for empty input', () => {
    expect(resolveInput('   ', 'google', '')).toBeNull()
  })
})

describe('searchHomeUrl', () => {
  it('returns the engine home page', () => {
    expect(searchHomeUrl('google', '')).toBe('https://www.google.com/')
    expect(searchHomeUrl('duckduckgo', '')).toBe('https://duckduckgo.com/')
    expect(searchHomeUrl('bing', '')).toBe('https://www.bing.com/')
  })
  it('uses the custom engine origin and falls back to google', () => {
    expect(searchHomeUrl('custom', 'https://s.example/search?q=%s')).toBe('https://s.example/')
    expect(searchHomeUrl('custom', '')).toBe('https://www.google.com/')
    expect(searchHomeUrl('unknown', '')).toBe('https://www.google.com/')
  })
})

describe('displayUrl', () => {
  it('shows host and path', () => {
    expect(displayUrl('https://www.example.com/path?x=1')).toBe('www.example.com/path?x=1')
  })
})

describe('siteLabel', () => {
  it('shows the domain without www', () => {
    expect(siteLabel('https://www.example.com/path?x=1')).toBe('example.com')
    expect(siteLabel('https://sub.example.com:8443/path')).toBe('sub.example.com:8443')
    expect(siteLabel('http://example.com')).toBe('example.com')
  })
  it('returns empty for urls without a host', () => {
    expect(siteLabel('')).toBe('')
    expect(siteLabel('about:blank')).toBe('')
    expect(siteLabel('not a url')).toBe('')
  })
})
