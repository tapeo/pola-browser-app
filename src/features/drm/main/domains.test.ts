import { describe, expect, it } from 'vitest'

import { STREAMING_DOMAINS, isKnownStreamingDomain } from './domains'

describe('known streaming domains', () => {
  it('matches known services and their subdomains', () => {
    expect(isKnownStreamingDomain('https://www.netflix.com/watch/123')).toBe(true)
    expect(isKnownStreamingDomain('https://netflix.com/')).toBe(true)
    expect(isKnownStreamingDomain('https://open.spotify.com/')).toBe(true)
    expect(isKnownStreamingDomain('https://player.primevideo.com/')).toBe(true)
    expect(isKnownStreamingDomain('https://tv.apple.com/us/show/1')).toBe(true)
    expect(isKnownStreamingDomain('https://music.apple.com/')).toBe(true)
  })

  it('does not match lookalike or non-drm sites', () => {
    expect(isKnownStreamingDomain('https://notnetflix.com/')).toBe(false)
    expect(isKnownStreamingDomain('https://netflix.com.example.org/')).toBe(false)
    expect(isKnownStreamingDomain('https://www.youtube.com/watch?v=1')).toBe(false)
    expect(isKnownStreamingDomain('https://example.com/')).toBe(false)
    expect(isKnownStreamingDomain('https://apple.com/')).toBe(false)
  })

  it('rejects non-web urls and malformed input', () => {
    expect(isKnownStreamingDomain('pola-drm://warning/?url=https%3A%2F%2Fwww.netflix.com')).toBe(false)
    expect(isKnownStreamingDomain('file:///tmp/netflix.com')).toBe(false)
    expect(isKnownStreamingDomain('')).toBe(false)
    expect(isKnownStreamingDomain('not a url')).toBe(false)
  })

  it('keeps the fallback list normalized and unique', () => {
    expect(STREAMING_DOMAINS.length).toBeGreaterThan(0)
    expect(new Set(STREAMING_DOMAINS).size).toBe(STREAMING_DOMAINS.length)
    for (const domain of STREAMING_DOMAINS) {
      expect(domain).toBe(domain.toLowerCase())
      expect(domain.startsWith('www.')).toBe(false)
      expect(domain.includes('/')).toBe(false)
    }
  })
})
