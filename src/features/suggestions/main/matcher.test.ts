import { describe, expect, it } from 'vitest'
import { rankSuggestions } from './matcher'
import type { ProfileSuggestions } from '../shared/types'

const NOW = Date.UTC(2026, 11, 16)

function emptyProfile(): ProfileSuggestions {
  return { visits: {}, queries: {}, faviconsByOrigin: {} }
}

function visit(url: string, title: string, ageDays: number, visitCount = 1, typedCount = 0) {
  return {
    url,
    title,
    visitCount,
    typedCount,
    lastVisitAt: NOW - ageDays * 86400000
  }
}

function query(text: string, ageDays: number, count = 1) {
  return {
    query: text,
    count,
    lastUsedAt: NOW - ageDays * 86400000
  }
}

describe('rankSuggestions', () => {
  it('returns nothing for empty or blank queries', () => {
    const profile = emptyProfile()
    expect(rankSuggestions(profile, '', NOW)).toEqual([])
    expect(rankSuggestions(profile, '   ', NOW)).toEqual([])
  })

  it('ranks host prefix matches above substring matches', () => {
    const profile = emptyProfile()
    profile.visits['https://github.com/'] = visit('https://github.com/', 'GitHub', 2, 3, 0)
    profile.visits['https://example.com/git-guide'] = visit(
      'https://example.com/git-guide',
      'A git guide',
      1,
      5,
      0
    )
    const items = rankSuggestions(profile, 'git', NOW)
    expect(items.length).toBe(2)
    expect(items[0].kind).toBe('visit')
    if (items[0].kind === 'visit') {
      expect(items[0].url).toBe('https://github.com/')
    }
  })

  it('requires all tokens to match and ignores diacritics and case', () => {
    const profile = emptyProfile()
    profile.visits['https://example.com/a'] = visit('https://example.com/a', 'Citta di Roma', 1)
    profile.visits['https://example.com/b'] = visit('https://example.com/b', 'Citta di Milano', 1)
    const items = rankSuggestions(profile, 'citta roma', NOW)
    expect(items.length).toBe(1)
    if (items[0].kind === 'visit') {
      expect(items[0].url).toBe('https://example.com/a')
    }
  })

  it('balances visits and queries for word-like inputs and caps to six', () => {
    const profile = emptyProfile()
    for (let index = 0; index < 10; index += 1) {
      const url = `https://news.example.com/article-${index}`
      profile.visits[url] = visit(url, `news article ${index}`, 1, 2)
    }
    profile.queries['news today'] = query('news today', 1, 2)
    profile.queries['news italy'] = query('news italy', 1, 1)
    const items = rankSuggestions(profile, 'news', NOW)
    expect(items.length).toBeLessThanOrEqual(6)
    const queryItems = items.filter((item) => item.kind === 'query')
    expect(queryItems.length).toBeGreaterThanOrEqual(1)
  })

  it('favors visits for host-like inputs and skips the identical query', () => {
    const profile = emptyProfile()
    profile.visits['https://example.com/'] = visit('https://example.com/', 'Example', 1, 2)
    profile.queries['example.com'] = query('example.com', 1, 1)
    const items = rankSuggestions(profile, 'example.com', NOW)
    expect(items.length).toBe(1)
    expect(items[0].kind).toBe('visit')
  })

  it('keeps only visited pages when visitsOnly is set', () => {
    const profile = emptyProfile()
    profile.visits['https://news.example.com/article'] = visit('https://news.example.com/article', 'News article', 1, 2)
    profile.queries['news today'] = query('news today', 1, 2)
    const snapshot = {
      activeSpaceId: 's1',
      activeTabId: null,
      tabs: [
        {
          tabId: 'tab-1',
          profileId: 'p1',
          url: 'https://news.example.com/',
          title: 'News',
          favicon: '',
          pinnedFavicon: '',
          pinnedUrl: '',
          tabKind: 'regular' as const,
          spaceId: 's1',
          spaceName: 'Home',
          spaceEmoji: '🏠',
          lastActiveAt: NOW,
          loaded: true
        }
      ]
    }
    const items = rankSuggestions(profile, 'news', NOW, 6, snapshot, true)
    expect(items.map((item) => item.kind)).toEqual(['visit'])
  })

  it('returns favicon urls from the origin map', () => {
    const profile = emptyProfile()
    profile.visits['https://example.com/page'] = visit('https://example.com/page', 'Example page', 1)
    profile.faviconsByOrigin['https://example.com'] = 'data:image/png;base64,AAAA'
    const items = rankSuggestions(profile, 'example', NOW)
    expect(items.length).toBe(1)
    if (items[0].kind === 'visit') {
      expect(items[0].favicon).toBe('data:image/png;base64,AAAA')
    }
  })
})
