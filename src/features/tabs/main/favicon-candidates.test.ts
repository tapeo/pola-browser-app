import { describe, expect, it } from 'vitest'

import { faviconCandidates, isSvgFaviconUrl, rootFaviconUrl } from './favicon-candidates'

describe('faviconCandidates', () => {
  it('keeps declared raster icons and appends the root favicon last', () => {
    expect(faviconCandidates(['https://site.test/icon.png'], 'https://site.test/article')).toEqual([
      'https://site.test/icon.png',
      'https://site.test/favicon.ico'
    ])
  })

  it('does not duplicate the root favicon when the page already declares it', () => {
    expect(faviconCandidates(['https://site.test/favicon.ico'], 'https://site.test/')).toEqual(['https://site.test/favicon.ico'])
  })

  it('uses the root favicon when the page probe fails or declares nothing', () => {
    expect(faviconCandidates(null, 'https://site.test/')).toEqual(['https://site.test/favicon.ico'])
    expect(faviconCandidates([], 'https://site.test/')).toEqual(['https://site.test/favicon.ico'])
  })

  it('skips SVG icons before downloading them', () => {
    expect(faviconCandidates(['https://site.test/icon.svg', 'data:image/svg+xml,<svg/>'], 'https://site.test/')).toEqual(['https://site.test/favicon.ico'])
  })

  it('has no root fallback for non-http pages', () => {
    expect(faviconCandidates(null, 'about:blank')).toEqual([])
    expect(rootFaviconUrl('file:///tmp/page.html')).toBeNull()
  })
})

describe('isSvgFaviconUrl', () => {
  it('recognises SVG paths case-insensitively', () => {
    expect(isSvgFaviconUrl('https://site.test/Icon.SVG?version=2')).toBe(true)
    expect(isSvgFaviconUrl('https://site.test/icon.png')).toBe(false)
  })

  it('recognises inline SVG data URLs', () => {
    expect(isSvgFaviconUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBe(true)
    expect(isSvgFaviconUrl('data:image/png;base64,AAAA')).toBe(false)
  })
})
