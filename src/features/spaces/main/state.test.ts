import { describe, expect, it } from 'vitest'
import type { TabRecord } from '@/shared/common/types'
import {
  createDefaultSpaces,
  electActiveTab,
  insertPlacement,
  movePlacement,
  moveSpace,
  pickRecentTab,
  pinnedResetPatch,
  projectSpacesForPersistence,
  pushRecentTab,
  removePlacement,
  siblingIds,
  visibleOrder
} from './state'

describe('spaces state', () => {
  it('orders siblings and moves between sections', () => {
    const slice = createDefaultSpaces()
    slice.spaces.push({ id: 's1', name: 'A', emoji: '🏠', defaultProfileId: 'p1' })
    slice.folders.push({ id: 'f1', spaceId: 's1', name: 'Folder', collapsed: false, order: 0, parentId: null })
    insertPlacement(slice, 't1', 'regular', 's1', null, null)
    insertPlacement(slice, 't2', 'regular', 's1', null, null)
    insertPlacement(slice, 't3', 'regular', 's1', null, 't2')
    expect(siblingIds(slice, 'regular', 's1', null)).toEqual(['t1', 't3', 't2'])

    movePlacement(slice, 't2', 'pinned', 's1', 'f1', null)
    expect(siblingIds(slice, 'regular', 's1', null)).toEqual(['t1', 't3'])
    expect(siblingIds(slice, 'pinned', 's1', 'f1')).toEqual(['t2'])
    expect(visibleOrder(slice, 's1')).toEqual(['t2', 't1', 't3'])

    insertPlacement(slice, 't4', 'essential', null, null, null)
    insertPlacement(slice, 't5', 'pinned', 's1', null, null)
    expect(visibleOrder(slice, 's1')).toEqual(['t4', 't2', 't5', 't1', 't3'])

    removePlacement(slice, 't1')
    expect(siblingIds(slice, 'regular', 's1', null)).toEqual(['t3'])
  })
})

describe('private placement projection', () => {
  it('drops private placements and nulls the active tabs that point to them', () => {
    const slice = createDefaultSpaces()
    slice.spaces.push({ id: 's1', name: 'Home', emoji: '🏠', defaultProfileId: 'p1' })
    slice.folders.push({ id: 'f1', spaceId: 's1', name: 'Keep', collapsed: false, order: 0, parentId: null })
    insertPlacement(slice, 't1', 'regular', 's1', null, null)
    insertPlacement(slice, 't2', 'regular', 's1', null, null)
    slice.placements.t2.private = true
    slice.activeSpaceId = 's1'
    slice.activeTabIdBySpace = { s1: 't2' }
    const projected = projectSpacesForPersistence(slice)
    expect(projected.spaces.map((space) => space.id)).toEqual(['s1'])
    expect(projected.folders.map((folder) => folder.id)).toEqual(['f1'])
    expect(Object.keys(projected.placements)).toEqual(['t1'])
    expect(projected.activeSpaceId).toBe('s1')
    expect(projected.activeTabIdBySpace).toEqual({ s1: null })
    expect(Object.keys(slice.placements)).toEqual(['t1', 't2'])
  })

  it('keeps the private flag when moving a placement', () => {
    const slice = createDefaultSpaces()
    slice.spaces.push({ id: 's1', name: 'Home', emoji: '🏠', defaultProfileId: 'p1' })
    insertPlacement(slice, 't1', 'regular', 's1', null, null)
    slice.placements.t1.private = true
    movePlacement(slice, 't1', 'regular', 's1', null, null)
    expect(slice.placements.t1.private).toBe(true)
  })
})

describe('nested visible order', () => {
  it('walks subfolders before the folder tabs', () => {
    const slice = createDefaultSpaces()
    slice.spaces.push({ id: 's1', name: 'A', emoji: '🏠', defaultProfileId: 'p1' })
    slice.folders.push({ id: 'a', spaceId: 's1', name: 'A', collapsed: false, order: 0, parentId: null })
    slice.folders.push({ id: 'b', spaceId: 's1', name: 'B', collapsed: false, order: 1, parentId: null })
    slice.folders.push({ id: 'a1', spaceId: 's1', name: 'A1', collapsed: false, order: 0, parentId: 'a' })
    insertPlacement(slice, 'ta', 'pinned', 's1', 'a', null)
    insertPlacement(slice, 'ta1', 'pinned', 's1', 'a1', null)
    insertPlacement(slice, 'tb', 'pinned', 's1', 'b', null)
    insertPlacement(slice, 'tr', 'regular', 's1', null, null)
    expect(visibleOrder(slice, 's1')).toEqual(['ta1', 'ta', 'tb', 'tr'])
  })
})

function tabRecord(id: string, url: string, title: string, lastActiveAt: number): TabRecord {
  return { id, profileId: 'p1', url, title, favicon: '', pinnedUrl: '', pinnedFavicon: '', history: null, lastActiveAt }
}

describe('pinned reset patch', () => {
  const history = { entries: [{ url: 'https://a.test/x', title: 'X' }], index: 0 }

  function record(
    url: string,
    pinnedUrl: string,
    title = 'Title',
    favicon = 'icon',
    tabHistory: TabRecord['history'] = null,
    pinnedFavicon = ''
  ): TabRecord {
    return { id: 't1', profileId: 'p1', url, pinnedUrl, title, favicon, pinnedFavicon, history: tabHistory, lastActiveAt: 1 }
  }

  it('returns null without a pinned URL', () => {
    expect(pinnedResetPatch(record('https://a.test/x', '', 'Title', 'icon', history))).toBe(null)
  })

  it('returns null when already at the pinned URL without history', () => {
    expect(pinnedResetPatch(record('https://a.test/x', 'https://a.test/x'))).toBe(null)
  })

  it('drops history while keeping title and favicon when the URL matches', () => {
    const current = record('https://a.test/x', 'https://a.test/x', 'Title', 'icon', history)
    expect(pinnedResetPatch(current)).toEqual({ url: 'https://a.test/x', history: null, title: 'Title', favicon: 'icon' })
  })

  it('keeps the favicon on the same origin and clears the title', () => {
    const current = record('https://a.test/other', 'https://a.test/x', 'Other', 'icon', history)
    expect(pinnedResetPatch(current)).toEqual({ url: 'https://a.test/x', history: null, title: '', favicon: 'icon' })
  })

  it('clears title and favicon on a different origin', () => {
    const current = record('https://b.test/other', 'https://a.test/x', 'Other', 'icon', history)
    expect(pinnedResetPatch(current)).toEqual({ url: 'https://a.test/x', history: null, title: '', favicon: '' })
  })

  it('restores the pinned favicon after navigating to another origin', () => {
    const current = record('https://b.test/other', 'https://a.test/x', 'Other', 'other-icon', history, 'pinned-icon')
    expect(pinnedResetPatch(current)).toEqual({ url: 'https://a.test/x', history: null, title: '', favicon: 'pinned-icon' })
  })

  it('restores the pinned favicon after navigating away on the same origin', () => {
    const current = record('https://a.test/other', 'https://a.test/x', 'Other', 'other-icon', history, 'pinned-icon')
    expect(pinnedResetPatch(current)).toEqual({ url: 'https://a.test/x', history: null, title: '', favicon: 'pinned-icon' })
  })

  it('keeps the current favicon at the pinned URL, falling back to the pinned one', () => {
    const current = record('https://a.test/x', 'https://a.test/x', 'Title', 'icon', history, 'pinned-icon')
    expect(pinnedResetPatch(current)).toEqual({ url: 'https://a.test/x', history: null, title: 'Title', favicon: 'icon' })
    const missingCurrent = record('https://a.test/x', 'https://a.test/x', 'Title', '', history, 'pinned-icon')
    expect(pinnedResetPatch(missingCurrent)).toEqual({ url: 'https://a.test/x', history: null, title: 'Title', favicon: 'pinned-icon' })
  })

  it('treats an invalid URL as a different origin without throwing', () => {
    const current = record('not a url', 'https://a.test/x', 'Other', 'icon', history)
    expect(pinnedResetPatch(current)).toEqual({ url: 'https://a.test/x', history: null, title: '', favicon: '' })
  })
})

describe('recent tabs', () => {
  it('pushes a tab to the front, removes duplicates and respects the cap', () => {
    expect(pushRecentTab(['a', 'b', 'c'], 'b', 5)).toEqual(['b', 'a', 'c'])
    expect(pushRecentTab(['a', 'b'], 'c', 5)).toEqual(['c', 'a', 'b'])
    expect(pushRecentTab(['a', 'b', 'c'], 'd', 2)).toEqual(['d', 'a'])
  })

  it('picks the first eligible tab that is not the current one', () => {
    const eligible = (tabId: string) => tabId !== 'x'
    expect(pickRecentTab(['a', 'b'], 'a', () => true)).toBe('b')
    expect(pickRecentTab(['x', 'b'], 'a', eligible)).toBe('b')
    expect(pickRecentTab(['a', 'x'], 'a', () => true)).toBe('x')
    expect(pickRecentTab(['a'], 'a', () => true)).toBe(null)
    expect(pickRecentTab([], 'a', () => true)).toBe(null)
  })

  it('toggles between two tabs over successive pushes', () => {
    let list: string[] = []
    list = pushRecentTab(list, 'a', 50)
    expect(pickRecentTab(list, 'a', () => true)).toBe(null)
    list = pushRecentTab(list, 'b', 50)
    expect(pickRecentTab(list, 'b', () => true)).toBe('a')
    list = pushRecentTab(list, 'a', 50)
    expect(pickRecentTab(list, 'a', () => true)).toBe('b')
  })
})

describe('panel tabs', () => {
  it('elects an active tab skipping the excluded and docked tabs', () => {
    const slice = createDefaultSpaces()
    slice.spaces.push({ id: 's1', name: 'A', emoji: '🏠', defaultProfileId: 'p1' })
    insertPlacement(slice, 't1', 'regular', 's1', null, null)
    insertPlacement(slice, 't2', 'regular', 's1', null, null)
    insertPlacement(slice, 't3', 'essential', null, null, null)
    const tabs: Record<string, TabRecord> = {
      t1: tabRecord('t1', 'https://example.com/a', 'One', 10),
      t2: tabRecord('t2', 'https://example.com/b', 'Two', 20),
      t3: tabRecord('t3', 'https://example.com/c', 'Three', 30)
    }
    const loaded = (tabId: string) => tabId !== 't2'
    expect(electActiveTab(slice, tabs, 's1', 't1', 't3', loaded)).toBe(null)
    expect(electActiveTab(slice, tabs, 's1', 't2', 't3', () => true)).toBe('t1')
    expect(electActiveTab(slice, tabs, 's1', 't1', 't3', () => true)).toBe('t2')
    expect(electActiveTab(slice, tabs, 's1', 't1', null, () => true)).toBe('t3')
  })
})

describe('space order', () => {
  function sliceWithSpaces(ids: string[]) {
    const slice = createDefaultSpaces()
    for (const id of ids) {
      slice.spaces.push({ id, name: id, emoji: '🏠', defaultProfileId: 'p1' })
    }
    return slice
  }

  it('moves a space to the start, in the middle and to the end', () => {
    const start = sliceWithSpaces(['a', 'b', 'c'])
    expect(moveSpace(start, 'c', 'a')).toBe(true)
    expect(start.spaces.map((space) => space.id)).toEqual(['c', 'a', 'b'])

    const middle = sliceWithSpaces(['a', 'b', 'c', 'd'])
    expect(moveSpace(middle, 'a', 'c')).toBe(true)
    expect(middle.spaces.map((space) => space.id)).toEqual(['b', 'a', 'c', 'd'])

    const end = sliceWithSpaces(['a', 'b', 'c'])
    expect(moveSpace(end, 'a', null)).toBe(true)
    expect(end.spaces.map((space) => space.id)).toEqual(['b', 'c', 'a'])
  })

  it('leaves the order alone when a space is missing', () => {
    const slice = sliceWithSpaces(['a', 'b'])
    expect(moveSpace(slice, 'missing', 'a')).toBe(false)
    expect(moveSpace(slice, 'a', 'missing')).toBe(false)
    expect(slice.spaces.map((space) => space.id)).toEqual(['a', 'b'])
  })
})
