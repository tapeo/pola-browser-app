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

  it('keeps sidebar tabs above suggestions and caps them at three when suggestions fill the rest', () => {
    const profile = emptyProfile()
    for (let index = 0; index < 4; index += 1) {
      const url = `https://history-alpha-${index}.example/`
      profile.visits[url] = {
        url,
        title: `Alpha history ${index}`,
        visitCount: index + 1,
        typedCount: 0,
        lastVisitAt: NOW
      }
    }
    const tabs = Array.from({ length: 5 }, (_, index) =>
      candidate({
        tabId: `t-alpha-${index}`,
        url: `https://alpha-${index}.example/`,
        title: `Alpha ${index}`,
        spaceId: 's1',
        spaceName: 'Home'
      })
    )
    const items = rankSuggestions(profile, 'alpha', NOW, 6, snapshot(tabs))
    expect(items.length).toBe(6)
    expect(items.slice(0, 3).every((item) => item.kind === 'tab')).toBe(true)
    expect(items.slice(3).every((item) => item.kind === 'visit')).toBe(true)
  })

  it('lets more sidebar tabs fill the list when suggestions are scarce', () => {
    const profile = emptyProfile()
    for (let index = 0; index < 2; index += 1) {
      const url = `https://history-beta-${index}.example/`
      profile.visits[url] = {
        url,
        title: `Beta history ${index}`,
        visitCount: 2,
        typedCount: 0,
        lastVisitAt: NOW
      }
    }
    const tabs = Array.from({ length: 5 }, (_, index) =>
      candidate({
        tabId: `t-beta-${index}`,
        url: `https://beta-${index}.example/`,
        title: `Beta ${index}`
      })
    )
    const items = rankSuggestions(profile, 'beta', NOW, 6, snapshot(tabs))
    expect(items.length).toBe(6)
    expect(items.filter((item) => item.kind === 'tab').length).toBe(4)
    expect(items.filter((item) => item.kind === 'visit').length).toBe(2)
    expect(items.slice(0, 4).every((item) => item.kind === 'tab')).toBe(true)
  })

  it('surfaces a visit for a sidebar tab dropped by the cap', () => {
    const profile = emptyProfile()
    const droppedUrl = 'https://delta4.example/page'
    const historyUrls = [droppedUrl, 'https://delta-history.example/one', 'https://delta-history.example/two']
    for (const [index, url] of historyUrls.entries()) {
      profile.visits[url] = {
        url,
        title: index === 0 ? 'Delta dropped page' : `Delta history ${index}`,
        visitCount: 1,
        typedCount: 0,
        lastVisitAt: NOW
      }
    }
    const tabs = [
      candidate({ tabId: 't-delta-1', url: 'https://delta1.example/page', title: 'Delta one', tabKind: 'essential', spaceId: null, spaceName: '', spaceEmoji: '' }),
      candidate({ tabId: 't-delta-2', url: 'https://delta2.example/page', title: 'Delta two', tabKind: 'essential', spaceId: null, spaceName: '', spaceEmoji: '' }),
      candidate({ tabId: 't-delta-3', url: 'https://delta3.example/page', title: 'Delta three', tabKind: 'essential', spaceId: null, spaceName: '', spaceEmoji: '' }),
      candidate({ tabId: 't-delta-4', url: droppedUrl, title: 'Delta four', tabKind: 'regular', lastActiveAt: NOW - 100 * 86400000 })
    ]
    const items = rankSuggestions(profile, 'delta', NOW, 6, snapshot(tabs))
    expect(items.filter((item) => item.kind === 'tab').length).toBe(3)
    expect(items.some((item) => item.kind === 'visit' && item.url === droppedUrl)).toBe(true)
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
