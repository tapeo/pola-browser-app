import { describe, expect, it } from 'vitest'
import { rankSuggestions } from './matcher'
import type { ProfileSuggestions, TabCandidate, TabCandidateSnapshot } from '../shared/types'

const NOW = Date.UTC(2026, 11, 16)

function emptyProfile(): ProfileSuggestions {
  return { visits: {}, queries: {}, faviconsByOrigin: {} }
}

function candidate(partial: Partial<TabCandidate>): TabCandidate {
  return {
    tabId: 'tab-1',
    profileId: 'p1',
    url: 'https://example.com/',
    title: 'Example',
    favicon: '',
    pinnedFavicon: '',
    pinnedUrl: '',
    tabKind: 'regular',
    spaceId: 's1',
    spaceName: 'Home',
    spaceEmoji: '🏠',
    lastActiveAt: NOW,
    loaded: true,
    ...partial
  }
}

function snapshot(tabs: TabCandidate[], activeSpaceId = 's1', activeTabId: string | null = null): TabCandidateSnapshot {
  return { activeSpaceId, activeTabId, tabs }
}

describe('rankSuggestions with saved tabs', () => {
  it('matches tabs by title, host, path and pinned URL', () => {
    const profile = emptyProfile()
    const tabs = [
      candidate({ tabId: 't-docs', title: 'Documentation', url: 'https://docs.example.com/guide', tabKind: 'essential', spaceId: null, spaceName: '', spaceEmoji: '' }),
      candidate({ tabId: 't-pin', title: '', url: 'https://pinned.example.com/current', pinnedUrl: 'https://original-pin.example.org/start', tabKind: 'pinned' }),
      candidate({ tabId: 't-reg', title: 'Regular page', url: 'https://regular.example.com/data', tabKind: 'regular', loaded: false })
    ]
    const snap = snapshot(tabs)
    const docs = rankSuggestions(profile, 'documentation', NOW, 6, snap)
    expect(docs.map((item) => item.kind)).toEqual(['tab'])
    const pin = rankSuggestions(profile, 'original-pin', NOW, 6, snap)
    expect(pin.length).toBe(1)
    if (pin[0].kind === 'tab') {
      expect(pin[0].tabId).toBe('t-pin')
    }
    const reg = rankSuggestions(profile, 'regular', NOW, 6, snap)
    expect(reg.length).toBe(1)
  })

  it('excludes the active tab and marks the active space', () => {
    const profile = emptyProfile()
    const tabs = [
      candidate({ tabId: 'active', title: 'Alpha', url: 'https://alpha.example.com/' }),
      candidate({ tabId: 'other', title: 'Alpha', url: 'https://alpha-other.example.com/' })
    ]
    const snap = snapshot(tabs, 's1', 'active')
    const items = rankSuggestions(profile, 'alpha', NOW, 6, snap)
    const ids = items.map((item) => item.id)
    expect(ids).not.toContain('tab:active')
    const other = items.find((item) => item.id === 'tab:other')
    expect(other && other.kind === 'tab' ? other.inActiveSpace : false).toBe(true)
  })

  it('suppresses a visit with the same URL in favour of the tab', () => {
    const profile = emptyProfile()
    profile.visits['https://pinned.example.com/current'] = {
      url: 'https://pinned.example.com/current',
      title: 'Pinned page',
      visitCount: 20,
      typedCount: 3,
      lastVisitAt: NOW
    }
    const snap = snapshot([candidate({ tabId: 't1', url: 'https://pinned.example.com/current', title: 'Pinned page', tabKind: 'pinned' })])
    const items = rankSuggestions(profile, 'pinned', NOW, 6, snap)
    expect(items.length).toBe(1)
    expect(items[0].kind).toBe('tab')
  })

  it('deduplicates tabs with the same URL in one space but keeps different spaces', () => {
    const profile = emptyProfile()
    const url = 'https://dup.example.com/'
    const tabs = [
      candidate({ tabId: 't-reg1', url, title: 'Dup', tabKind: 'regular', spaceId: 's1', loaded: true }),
      candidate({ tabId: 't-reg2', url, title: 'Dup', tabKind: 'regular', spaceId: 's1', loaded: false }),
      candidate({ tabId: 't-ess', url, title: 'Dup', tabKind: 'essential', spaceId: null, spaceName: '', spaceEmoji: '' }),
      candidate({ tabId: 't-other', url, title: 'Dup', tabKind: 'regular', spaceId: 's2', spaceName: 'Work', spaceEmoji: '' })
    ]
    const items = rankSuggestions(profile, 'dup', NOW, 6, snapshot(tabs))
    const ids = items.map((item) => item.id)
    expect(ids).toContain('tab:t-ess')
    expect(ids).toContain('tab:t-other')
    expect(ids).toContain('tab:t-reg1')
    expect(ids).not.toContain('tab:t-reg2')
  })

  it('enriches missing titles and favicons from visits and stored favicons', () => {
    const profile = emptyProfile()
    profile.visits['https://example.com/page'] = {
      url: 'https://example.com/page',
      title: 'Example page',
      visitCount: 1,
      typedCount: 0,
      lastVisitAt: NOW
    }
    profile.faviconsByOrigin['https://example.com'] = 'data:image/png;base64,AAAA'
    const snap = snapshot([candidate({ tabId: 't1', url: 'https://example.com/page', title: '', loaded: false })])
    const items = rankSuggestions(profile, 'example', NOW, 6, snap)
    expect(items.length).toBe(1)
    if (items[0].kind === 'tab') {
      expect(items[0].title).toBe('Example page')
      expect(items[0].favicon).toBe('data:image/png;base64,AAAA')
    }
  })

  it('sanitizes sensitive query parameters and skips non-web tabs', () => {
    const profile = emptyProfile()
    const tabs = [
      candidate({ tabId: 't-cb', url: 'https://example.com/callback?code=123&x=1', title: 'Callback' }),
      candidate({ tabId: 't-blank', url: 'about:blank', title: 'Blank', tabKind: 'essential', spaceId: null, spaceName: '', spaceEmoji: '' })
    ]
    const snap = snapshot(tabs)
    const items = rankSuggestions(profile, 'callback', NOW, 6, snap)
    expect(items.length).toBe(1)
    if (items[0].kind === 'tab') {
      expect(items[0].displayUrl).toBe('example.com/callback')
    }
    expect(rankSuggestions(profile, 'code', NOW, 6, snap)).toEqual([])
    expect(rankSuggestions(profile, 'blank', NOW, 6, snap)).toEqual([])
  })
})
