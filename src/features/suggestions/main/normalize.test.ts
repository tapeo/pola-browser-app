import { describe, expect, it } from 'vitest'
import { cleanTitle, normalizeQuery, normalizeText, normalizeUrl, queryKey } from './normalize'

describe('normalizeUrl', () => {
  it('keeps http and https urls and removes tracking parameters and hashes', () => {
    const normalized = normalizeUrl(
      'https://Example.com/Path?utm_source=x&utm_medium=y&id=42&fbclid=abc#sectionrolet'
    )
    expect(normalized).toBe('https://example.com/Path?id=42')
  })

  it('canonicalizes root urls', () => {
    expect(normalizeUrl('https://example.com')).toBe('https://example.com/')
    expect(normalizeUrl('https://example.com/')).toBe('https://example.com/')
    expect(normalizeUrl('https://example.com/#top')).toBe('https://example.com/')
  })

  it('rejects non-web schemes and credentials', () => {
    expect(normalizeUrl('about:blank')).toBeNull()
    expect(normalizeUrl('chrome://settings')).toBeNull()
    expect(normalizeUrl('file:///tmp/x')).toBeNull()
    expect(normalizeUrl('javascript:alert(1)')).toBeNull()
    expect(normalizeUrl('https://user:pass@example.com/')).toBeNull()
  })

  it('rejects urls with sensitive parameters', () => {
    expect(normalizeUrl('https://example.com/cb?code=123')).toBeNull()
    expect(normalizeUrl('https://example.com/cb?access_token=abc')).toBeNull()
    expect(normalizeUrl('https://example.com/cb?SESSION=xyz')).toBeNull()
  })

  it('rejects overly long urls', () => {
    expect(normalizeUrl(`https://example.com/${'a'.repeat(600)}`)).toBeNull()
  })
})

describe('text helpers', () => {
  it('normalizes case and diacritics', () => {
    expect(normalizeText('Città Perù')).toBe('citta peru')
  })

  it('collapses query whitespace and builds query keys', () => {
    expect(normalizeQuery('  coffee   shop  ')).toBe('coffee shop')
    expect(queryKey('  Coffee   Shop ')).toBe('coffee shop')
  })

  it('trims titles', () => {
    expect(cleanTitle('  Hello   world ')).toBe('Hello world')
  })
})
