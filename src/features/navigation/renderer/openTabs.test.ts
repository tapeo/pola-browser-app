import { describe, expect, it } from 'vitest'
import type { Placement, Space, TabRecord, TabRuntime, TabView } from '@/shared/common/types'
import { MAX_SUGGESTIONS } from '@/features/suggestions/shared/types'
import { openTabSuggestions } from './openTabs'

const SPACES: Space[] = [
  { id: 's1', name: 'Work', emoji: '💼', defaultProfileId: 'p1' },
  { id: 's2', name: 'Home', emoji: '🏠', defaultProfileId: 'p1' }
]

interface TabOptions {
  title?: string
  url?: string
  lastActiveAt?: number
  loaded?: boolean
  favicon?: string
  pinnedFavicon?: string
}

function makeTab(id: string, options: TabOptions): TabView {
  const title = options.title ?? id
  const url = options.url ?? `https://${id}.example`
  let loaded = true
  if (options.loaded === false) {
    loaded = false
  }
  let lastActiveAt = 0
  if (options.lastActiveAt !== undefined) {
    lastActiveAt = options.lastActiveAt
  }
  let favicon = ''
  if (options.favicon !== undefined) {
    favicon = options.favicon
  }
  let pinnedFavicon = ''
  if (options.pinnedFavicon !== undefined) {
    pinnedFavicon = options.pinnedFavicon
  }
  const record: TabRecord = {
    id,
    profileId: 'p1',
    url,
    title,
    favicon,
    pinnedUrl: url,
    pinnedFavicon,
    history: null,
    lastActiveAt
  }
  const runtime: TabRuntime = {
    loaded,
    loading: false,
    navigating: false,
    navigationStartedAt: 0,
    navigationEndedAt: null,
    interrupted: false,
    error: null,
    canGoBack: false,
    canGoForward: false,
    audible: false,
    crashed: false,
    faviconPending: false,
    liveFavicon: ''
  }
  return { record, runtime, placement: null }
}

function regular(spaceId: string, order: number): Placement {
  return { kind: 'regular', spaceId, folderId: null, order }
}

function essential(order: number): Placement {
  return { kind: 'essential', spaceId: null, folderId: null, order }
}

function makeView(
  tabs: Record<string, TabView>,
  placements: Record<string, Placement>,
  activeTabId: string | null,
  suggestionsEnabled: boolean = true
) {
  return {
    spaces: SPACES,
    tabs,
    placements,
    activeSpaceId: 's1',
    activeTabId,
    suggestionsEnabled
  }
}

describe('openTabSuggestions', () => {
  it('excludes the active tab and returns nothing when suggestions are off', () => {
    const tabs = {
      active: makeTab('active', { lastActiveAt: 30 }),
      other: makeTab('other', { lastActiveAt: 20 })
    }
    const placements = { active: regular('s1', 0), other: regular('s1', 1) }
    const active = openTabSuggestions(makeView(tabs, placements, 'active'))
    expect(active.map((item) => item.tabId)).toEqual(['other'])
    expect(openTabSuggestions(makeView(tabs, placements, 'active', false))).toEqual([])
  })

  it('skips private tabs in normal suggestions', () => {
    const tabs = { normal: makeTab('normal', { lastActiveAt: 20 }), secret: makeTab('secret', { lastActiveAt: 30 }) }
    tabs.secret.record.profileId = 'private'
    const placements = { normal: regular('s1', 0), secret: regular('s2', 1) }
    const items = openTabSuggestions(makeView(tabs, placements, null))
    expect(items.map((item) => item.tabId)).toEqual(['normal'])
  })

  it('skips tabs without a placement', () => {
    const tabs = { orphan: makeTab('orphan', { lastActiveAt: 10 }), placed: makeTab('placed', { lastActiveAt: 5 }) }
    const items = openTabSuggestions(makeView(tabs, { placed: regular('s1', 0) }, null))
    expect(items.map((item) => item.tabId)).toEqual(['placed'])
  })

  it('orders by last activation and puts never-activated tabs last by placement order', () => {
    const tabs = {
      old: makeTab('old', { lastActiveAt: 10 }),
      recent: makeTab('recent', { lastActiveAt: 40 }),
      middle: makeTab('middle', { lastActiveAt: 20 }),
      neverB: makeTab('neverB', {}),
      neverA: makeTab('neverA', {})
    }
    const placements = {
      old: regular('s1', 0),
      recent: regular('s2', 2),
      middle: regular('s1', 1),
      neverB: regular('s2', 5),
      neverA: regular('s1', 3)
    }
    const items = openTabSuggestions(makeView(tabs, placements, null))
    expect(items.map((item) => item.tabId)).toEqual(['recent', 'middle', 'old', 'neverA', 'neverB'])
  })

  it('caps the list at MAX_SUGGESTIONS', () => {
    const tabs: Record<string, TabView> = {}
    const placements: Record<string, Placement> = {}
    for (let index = 0; index < MAX_SUGGESTIONS + 3; index += 1) {
      const id = `t${index}`
      tabs[id] = makeTab(id, { lastActiveAt: index + 1 })
      placements[id] = regular('s1', index)
    }
    const items = openTabSuggestions(makeView(tabs, placements, null))
    expect(items).toHaveLength(MAX_SUGGESTIONS)
    expect(items[0].tabId).toBe(`t${MAX_SUGGESTIONS + 2}`)
  })

  it('fills space, essential, favicon and loaded fields', () => {
    const tabs = {
      work: makeTab('work', { lastActiveAt: 50, loaded: false, pinnedFavicon: 'pin.png' }),
      home: makeTab('home', { lastActiveAt: 40, favicon: 'fav.png' }),
      top: makeTab('top', { lastActiveAt: 30, title: '  Top  ' })
    }
    const placements = { work: regular('s1', 0), home: regular('s2', 1), top: essential(2) }
    const items = openTabSuggestions(makeView(tabs, placements, null))
    expect(items.map((item) => item.tabId)).toEqual(['work', 'home', 'top'])
    const work = items[0]
    const home = items[1]
    const top = items[2]
    expect(work.inActiveSpace).toBe(true)
    expect(work.spaceName).toBe('Work')
    expect(work.spaceEmoji).toBe('💼')
    expect(work.loaded).toBe(false)
    expect(work.favicon).toBe('pin.png')
    expect(work.displayUrl).toBe('work.example')
    expect(home.inActiveSpace).toBe(false)
    expect(home.spaceName).toBe('Home')
    expect(home.spaceEmoji).toBe('🏠')
    expect(home.favicon).toBe('fav.png')
    expect(top.tabKind).toBe('essential')
    expect(top.inActiveSpace).toBe(true)
    expect(top.spaceId).toBeNull()
    expect(top.spaceName).toBe('')
    expect(top.title).toBe('Top')
  })
})
