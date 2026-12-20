import { describe, expect, it } from 'vitest'
import type { Folder } from '@/shared/common/types'
import { childFolders } from '../shared/folderTree'
import {
  deleteFolderInState,
  migrateSpacesSlice,
  moveFolder,
  normalizeFolderOrders,
  repairFolderTree
} from './folderState'
import { createDefaultSpaces, insertPlacement, spacesSchema, visibleOrder, type SpacesSlice } from './state'

function folderSlice(orders: Record<string, number>, spaceId = 's1'): SpacesSlice {
  const slice = createDefaultSpaces()
  slice.spaces.push({ id: 's1', name: 'A', emoji: '🏠', defaultProfileId: 'p1' })
  slice.spaces.push({ id: 's2', name: 'B', emoji: '💼', defaultProfileId: 'p1' })
  for (const [id, order] of Object.entries(orders)) {
    slice.folders.push({ id, spaceId, name: id, collapsed: false, order, parentId: null })
  }
  return slice
}

function addFolder(slice: SpacesSlice, folder: Folder): void {
  slice.folders.push(folder)
}

function ids(slice: SpacesSlice, parentId: string | null, spaceId = 's1'): string[] {
  return childFolders(slice.folders, spaceId, parentId).map((folder) => folder.id)
}

function orders(slice: SpacesSlice, parentId: string | null, spaceId = 's1'): number[] {
  return childFolders(slice.folders, spaceId, parentId).map((folder) => folder.order)
}

function folder(id: string, spaceId = 's1', parentId: string | null = null, order = 0, name = id): Folder {
  return { id, spaceId, name, collapsed: false, order, parentId }
}

describe('folder ordering', () => {
  it('moves a folder to the front, middle and end', () => {
    const slice = folderSlice({ a: 0, b: 1, c: 2, d: 3 })
    expect(moveFolder(slice, 'd', 'a')).toBe(true)
    expect(ids(slice, null)).toEqual(['d', 'a', 'b', 'c'])
    expect(orders(slice, null)).toEqual([0, 1, 2, 3])

    expect(moveFolder(slice, 'd', 'c')).toBe(true)
    expect(ids(slice, null)).toEqual(['a', 'b', 'd', 'c'])
    expect(orders(slice, null)).toEqual([0, 1, 2, 3])

    expect(moveFolder(slice, 'a', null)).toBe(true)
    expect(ids(slice, null)).toEqual(['b', 'd', 'c', 'a'])
    expect(orders(slice, null)).toEqual([0, 1, 2, 3])
  })

  it('ignores moves that change nothing', () => {
    const slice = folderSlice({ a: 0, b: 1, c: 2 })
    expect(moveFolder(slice, 'b', 'b')).toBe(false)
    expect(ids(slice, null)).toEqual(['a', 'b', 'c'])
    expect(moveFolder(slice, 'b', 'c')).toBe(false)
    expect(moveFolder(slice, 'a', 'b')).toBe(false)
    expect(moveFolder(slice, 'c', null)).toBe(false)
    expect(orders(slice, null)).toEqual([0, 1, 2])
  })

  it('refuses a before folder from another space and missing ids', () => {
    const slice = folderSlice({ a: 0, b: 1 })
    addFolder(slice, folder('x', 's2', null, 0, 'x'))
    addFolder(slice, folder('y', 's2', null, 1, 'y'))
    expect(moveFolder(slice, 'b', 'x')).toBe(false)
    expect(ids(slice, null)).toEqual(['a', 'b'])
    expect(ids(slice, null, 's2')).toEqual(['x', 'y'])
    expect(orders(slice, null)).toEqual([0, 1])
    expect(orders(slice, null, 's2')).toEqual([0, 1])

    expect(moveFolder(slice, 'missing', 'a')).toBe(false)
    expect(moveFolder(slice, 'a', 'missing')).toBe(false)
    expect(ids(slice, null)).toEqual(['a', 'b'])
  })

  it('normalizes legacy gaps on move', () => {
    const slice = folderSlice({ a: 0, b: 2, c: 5 })
    expect(moveFolder(slice, 'c', 'a')).toBe(true)
    expect(ids(slice, null)).toEqual(['c', 'a', 'b'])
    expect(orders(slice, null)).toEqual([0, 1, 2])
  })

  it('renumbers folder orders after a removal', () => {
    const slice = folderSlice({ a: 0, b: 1, c: 2 })
    slice.folders = slice.folders.filter((item) => item.id !== 'a')
    normalizeFolderOrders(slice, 's1', null)
    expect(ids(slice, null)).toEqual(['b', 'c'])
    expect(orders(slice, null)).toEqual([0, 1])
  })

  it('moves folders into, out of and between parents', () => {
    const slice = folderSlice({})
    addFolder(slice, folder('a', 's1', null, 0))
    addFolder(slice, folder('b', 's1', null, 1))
    addFolder(slice, folder('a1', 's1', 'a', 0))
    addFolder(slice, folder('a2', 's1', 'a', 1))
    addFolder(slice, folder('b1', 's1', 'b', 0))

    expect(moveFolder(slice, 'b', null, 'a')).toBe(true)
    expect(slice.folders.find((item) => item.id === 'b')?.parentId).toBe('a')
    expect(ids(slice, 'a')).toEqual(['a1', 'a2', 'b'])
    expect(orders(slice, 'a')).toEqual([0, 1, 2])
    expect(ids(slice, null)).toEqual(['a'])
    expect(orders(slice, null)).toEqual([0])

    expect(moveFolder(slice, 'b', null, null)).toBe(true)
    expect(slice.folders.find((item) => item.id === 'b')?.parentId).toBeNull()
    expect(ids(slice, null)).toEqual(['a', 'b'])
    expect(orders(slice, null)).toEqual([0, 1])

    expect(moveFolder(slice, 'a1', 'b1', 'b')).toBe(true)
    expect(ids(slice, 'b')).toEqual(['a1', 'b1'])
    expect(orders(slice, 'b')).toEqual([0, 1])
    expect(ids(slice, 'a')).toEqual(['a2'])
    expect(orders(slice, 'a')).toEqual([0])
  })

  it('refuses a before folder that is not a sibling', () => {
    const slice = folderSlice({})
    addFolder(slice, folder('a', 's1', null, 0))
    addFolder(slice, folder('a1', 's1', 'a', 0))
    addFolder(slice, folder('a2', 's1', 'a', 1))
    addFolder(slice, folder('b', 's1', null, 1))
    expect(moveFolder(slice, 'a2', 'b', 'a')).toBe(false)
    expect(ids(slice, 'a')).toEqual(['a1', 'a2'])
    expect(moveFolder(slice, 'a1', 'a1', 'a')).toBe(false)
  })

  it('refuses the depth limit', () => {
    const slice = folderSlice({})
    addFolder(slice, folder('f1', 's1', null, 0))
    addFolder(slice, folder('f2', 's1', 'f1', 0))
    addFolder(slice, folder('f3', 's1', 'f2', 0))
    addFolder(slice, folder('f4', 's1', 'f3', 0))
    addFolder(slice, folder('f5', 's1', 'f4', 0))
    addFolder(slice, folder('x', 's1', null, 1))
    expect(moveFolder(slice, 'x', null, 'f5')).toBe(false)
    expect(slice.folders.find((item) => item.id === 'x')?.parentId).toBeNull()
    expect(moveFolder(slice, 'f1', null, 'f3')).toBe(false)
  })

  it('moves a folder into a nested parent and keeps visible order', () => {
    const slice = folderSlice({})
    addFolder(slice, folder('a', 's1', null, 0))
    addFolder(slice, folder('b', 's1', null, 1))
    addFolder(slice, folder('a1', 's1', 'a', 0))
    insertPlacement(slice, 'ta', 'pinned', 's1', 'a', null)
    insertPlacement(slice, 'ta1', 'pinned', 's1', 'a1', null)
    insertPlacement(slice, 'tb', 'pinned', 's1', 'b', null)
    insertPlacement(slice, 'tr', 'regular', 's1', null, null)
    expect(visibleOrder(slice, 's1')).toEqual(['ta1', 'ta', 'tb', 'tr'])
    expect(moveFolder(slice, 'b', null, 'a')).toBe(true)
    expect(visibleOrder(slice, 's1')).toEqual(['ta1', 'tb', 'ta', 'tr'])
  })
})

describe('folder delete', () => {
  it('lifts children into the deleted folder slot and tabs to the parent', () => {
    const slice = folderSlice({})
    addFolder(slice, folder('a', 's1', null, 0))
    addFolder(slice, folder('b', 's1', null, 1))
    addFolder(slice, folder('c', 's1', null, 2))
    addFolder(slice, folder('a1', 's1', 'a', 0))
    addFolder(slice, folder('a2', 's1', 'a', 1))
    insertPlacement(slice, 'tA', 'pinned', 's1', 'a', null)
    insertPlacement(slice, 'tA1', 'pinned', 's1', 'a1', null)
    insertPlacement(slice, 'tB', 'pinned', 's1', null, null)

    expect(deleteFolderInState(slice, 'a')).toBe(true)
    expect(ids(slice, null)).toEqual(['a1', 'a2', 'b', 'c'])
    expect(orders(slice, null)).toEqual([0, 1, 3, 4])
    expect(slice.folders.find((item) => item.id === 'a1')?.parentId).toBeNull()
    expect(slice.folders.find((item) => item.id === 'a2')?.parentId).toBeNull()
    expect(slice.folders.some((item) => item.id === 'a')).toBe(false)

    const parentPlacements = Object.entries(slice.placements)
      .filter(([, placement]) => placement.folderId === null && placement.kind === 'pinned')
      .sort((left, right) => left[1].order - right[1].order)
      .map(([tabId]) => tabId)
    expect(parentPlacements).toEqual(['tA', 'tB'])
    expect(slice.placements.tA1.folderId).toBe('a1')
    expect(deleteFolderInState(slice, 'missing')).toBe(false)
  })

  it('lifts children into the parent folder slot when nested', () => {
    const slice = folderSlice({})
    addFolder(slice, folder('a', 's1', null, 0))
    addFolder(slice, folder('a1', 's1', 'a', 0))
    addFolder(slice, folder('a2', 's1', 'a', 1))
    addFolder(slice, folder('x', 's1', 'a1', 0))
    insertPlacement(slice, 'tx', 'pinned', 's1', 'x', null)
    insertPlacement(slice, 'tA1', 'pinned', 's1', 'a1', null)
    insertPlacement(slice, 'tA', 'pinned', 's1', 'a', null)

    expect(deleteFolderInState(slice, 'a1')).toBe(true)
    expect(ids(slice, 'a')).toEqual(['x', 'a2'])
    expect(slice.folders.find((item) => item.id === 'x')?.parentId).toBe('a')
    const aIds = Object.entries(slice.placements)
      .filter(([, placement]) => placement.folderId === 'a')
      .sort((left, right) => left[1].order - right[1].order)
      .map(([tabId]) => tabId)
    expect(aIds).toEqual(['tA', 'tA1'])
    expect(slice.placements.tx.folderId).toBe('x')
  })
})

describe('folder repair and migration', () => {
  it('repairs invalid parents and renumbers groups', () => {
    const slice = folderSlice({})
    addFolder(slice, folder('root', 's1', null, 4))
    addFolder(slice, folder('orphan', 's1', 'missing', 9))
    addFolder(slice, folder('self', 's1', 'self', 7))
    addFolder(slice, folder('loopA', 's1', 'loopB', 5))
    addFolder(slice, folder('loopB', 's1', 'loopA', 6))
    addFolder(slice, folder('other', 's2', null, 0))
    addFolder(slice, folder('cross', 's1', 'other', 8))

    expect(repairFolderTree(slice)).toBe(true)
    expect(slice.folders.find((item) => item.id === 'orphan')?.parentId).toBeNull()
    expect(slice.folders.find((item) => item.id === 'self')?.parentId).toBeNull()
    expect(slice.folders.find((item) => item.id === 'cross')?.parentId).toBeNull()
    const rootFolders = slice.folders.filter((item) => item.spaceId === 's1' && item.parentId === null)
    expect(rootFolders.length).toBe(5)
    expect(slice.folders.find((item) => item.id === 'loopB')?.parentId).toBe('loopA')
    const sortedOrders = [...rootFolders].sort((a, b) => a.order - b.order).map((item) => item.order)
    expect(sortedOrders).toEqual([0, 1, 2, 3, 4])
    expect(repairFolderTree(slice)).toBe(false)
    expect(slice.folders.find((item) => item.id === 'other')?.parentId).toBeNull()
  })

  it('repairs placements pointing to missing or other-space folders', () => {
    const slice = folderSlice({})
    addFolder(slice, folder('a', 's1', null, 0))
    addFolder(slice, folder('o', 's2', null, 0))
    insertPlacement(slice, 'tIn', 'pinned', 's1', 'a', null)
    insertPlacement(slice, 'tMissing', 'pinned', 's1', 'gone', null)
    insertPlacement(slice, 'tOther', 'pinned', 's1', 'o', null)
    expect(repairFolderTree(slice)).toBe(true)
    expect(slice.placements.tIn.folderId).toBe('a')
    expect(slice.placements.tMissing.folderId).toBe(null)
    expect(slice.placements.tOther.folderId).toBe(null)
    const rootIds = Object.entries(slice.placements)
      .filter(([, placement]) => placement.folderId === null && placement.kind === 'pinned')
      .sort((left, right) => left[1].order - right[1].order)
      .map(([tabId]) => tabId)
    expect(rootIds.length).toBe(2)
    expect(rootIds.map((tabId) => slice.placements[tabId].order)).toEqual([1, 2])
    expect(repairFolderTree(slice)).toBe(false)
  })

  it('migrates v1 folders to top level and validates', () => {
    const legacy = {
      spaces: [{ id: 's1', name: 'A', emoji: '🏠', defaultProfileId: 'p1' }],
      folders: [{ id: 'f1', spaceId: 's1', name: 'Folder', collapsed: false, order: 0 }],
      placements: {},
      activeSpaceId: 's1',
      activeTabIdBySpace: { s1: null }
    }
    const migrated = migrateSpacesSlice(1, legacy) as { folders: { parentId: string | null }[] }
    expect(migrated.folders[0].parentId).toBeNull()
    const parsed = spacesSchema.safeParse(migrated)
    expect(parsed.success).toBe(true)
    const already = { folders: [{ id: 'f1', parentId: 'p' }] }
    expect(migrateSpacesSlice(2, already)).toBe(already)
  })
})
