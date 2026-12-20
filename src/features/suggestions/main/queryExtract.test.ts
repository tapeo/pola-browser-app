import { describe, expect, it } from 'vitest'
import { extractSearchQuery } from './queryExtract'

describe('extractSearchQuery', () => {
  it('extracts google queries across domains and ignores pagination and vertical tabs', () => {
    expect(extractSearchQuery('https://www.google.com/search?q=pola+browser&oq=pola&sourceid=chrome', 'google', '')).toBe(
      'pola browser'
    )
    expect(extractSearchQuery('https://www.google.it/search?q=citt%C3%A0&sourceid=x', 'google', '')).toBe('città')
    expect(extractSearchQuery('https://www.google.com/search?q=pola&start=10', 'google', '')).toBeNull()
    expect(extractSearchQuery('https://www.google.com/search?q=pola&tbm=isch', 'google', '')).toBeNull()
  })

  it('extracts duckduckgo queries', () => {
    expect(extractSearchQuery('https://duckduckgo.com/?q=minimal+browser&ia=web', 'duckduckgo', '')).toBe(
      'minimal browser'
    )
    expect(extractSearchQuery('https://html.duckduckgo.com/html/?q=hello+world', 'duckduckgo', '')).toBe('hello world')
  })

  it('extracts bing queries and ignores subsequent pages', () => {
    expect(
      extractSearchQuery('https://www.bing.com/search?q=reserved+instance+calculator&form=QBLH', 'bing', '')
    ).toBe('reserved instance calculator')
    expect(extractSearchQuery('https://www.bing.com/search?q=reserved&first=11', 'bing', '')).toBeNull()
  })

  it('extracts custom engine queries when %s is in the query string', () => {
    const template = 'https://search.example.com/find?q=%s&lang=it'
    expect(
      extractSearchQuery('https://search.example.com/find?q=mario&lang=it', 'custom', template)
    ).toBe('mario')
    expect(extractSearchQuery('https://other.example.com/find?q=mario', 'custom', template)).toBeNull()
  })

  it('extracts custom engine queries when %s is in the path', () => {
    const template = 'https://wiki.example.org/wiki/%s'
    expect(
      extractSearchQuery('https://wiki.example.org/wiki/Alan%20Turing', 'custom', template)
    ).toBe('Alan Turing')
    expect(extractSearchQuery('https://wiki.example.org/wiki/', 'custom', template)).toBeNull()
  })

  it('ignores search redirect pages and non-http urls', () => {
    expect(extractSearchQuery('https://www.google.com/url?q=https://example.com', 'google', '')).toBeNull()
    expect(extractSearchQuery('about:blank', 'google', '')).toBeNull()
  })
})
