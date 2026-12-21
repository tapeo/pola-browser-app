import { describe, expect, it } from 'vitest'

import { faviconCandidates, isSvgFaviconUrl, rootFaviconUrl } from './favicon-candidates'

describe('faviconCandidates', () => {
  it('keeps declared raster icons in page order and appends the root favicon last', () => {
    expect(faviconCandidates({ declared: ['https://site.test/a.png'], pageUrl: 'https://site.test/article' })).toEqual([
      'https://site.test/a.png',
      'https://site.test/favicon.ico'
    ])
  })

  it('prefers the order of the page links over the alphabetical order', () => {
    expect(
      faviconCandidates({
        declared: ['https://site.test/a.png', 'https://site.test/b.png'],
        ordered: ['https://site.test/b.png', 'https://site.test/a.png'],
        pageUrl: 'https://site.test/'
      })
    ).toEqual(['https://site.test/b.png', 'https://site.test/a.png', 'https://site.test/favicon.ico'])
  })

  it('puts new URLs before the ones already seen', () => {
    expect(
      faviconCandidates({
        declared: ['https://site.test/old.png', 'https://site.test/new.png'],
        ordered: ['https://site.test/old.png', 'https://site.test/new.png'],
        previous: ['https://site.test/old.png'],
        pageUrl: 'https://site.test/'
      })
    ).toEqual(['https://site.test/new.png', 'https://site.test/old.png', 'https://site.test/favicon.ico'])
  })

  it('puts raster icons before SVG icons inside the same group', () => {
    expect(
      faviconCandidates({
        declared: ['https://site.test/icon.svg', 'https://site.test/icon.png'],
        ordered: ['https://site.test/icon.svg', 'https://site.test/icon.png'],
        pageUrl: 'https://site.test/'
      })
    ).toEqual(['https://site.test/icon.png', 'https://site.test/icon.svg', 'https://site.test/favicon.ico'])
  })

  it('ranks a new SVG before an old raster icon', () => {
    expect(
      faviconCandidates({
        declared: ['https://site.test/old.png', 'https://site.test/new.svg'],
        ordered: ['https://site.test/old.png', 'https://site.test/new.svg'],
        previous: ['https://site.test/old.png'],
        pageUrl: 'https://site.test/'
      })
    ).toEqual(['https://site.test/new.svg', 'https://site.test/old.png', 'https://site.test/favicon.ico'])
  })

  it('keeps inline SVG data urls and drops duplicates', () => {
    expect(
      faviconCandidates({
        declared: ['data:image/svg+xml,<svg/>', 'data:image/svg+xml,<svg/>'],
        pageUrl: 'https://site.test/'
      })
    ).toEqual(['data:image/svg+xml,<svg/>', 'https://site.test/favicon.ico'])
  })

  it('does not duplicate the root favicon when the page already declares it', () => {
    expect(
      faviconCandidates({ declared: ['https://site.test/favicon.ico'], pageUrl: 'https://site.test/' })
    ).toEqual(['https://site.test/favicon.ico'])
  })

  it('uses the root favicon when the page probe fails or declares nothing', () => {
    expect(faviconCandidates({ declared: null, pageUrl: 'https://site.test/' })).toEqual(['https://site.test/favicon.ico'])
    expect(faviconCandidates({ declared: [], pageUrl: 'https://site.test/' })).toEqual(['https://site.test/favicon.ico'])
  })

  it('has no root fallback for non-http pages', () => {
    expect(faviconCandidates({ declared: null, pageUrl: 'about:blank' })).toEqual([])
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
