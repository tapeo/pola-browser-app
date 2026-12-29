import { z } from 'zod'
import type { Folder, Placement, Space, TabKind, TabRecord } from '@/shared/common/types'
import { sameOrigin } from '@/shared/common/url'
import { childFolders } from '../shared/folderTree'
import { rootItems, type RootItem } from '../shared/rootOrder'

export const spaceSchema = z.object({
  id: z.string(),
  name: z.string(),
  emoji: z.string(),
  defaultProfileId: z.string()
})

export const folderSchema = z.object({
  id: z.string(),
  spaceId: z.string(),
  name: z.string(),
  collapsed: z.boolean(),
  order: z.number(),
  parentId: z.string().nullable()
})

export const placementSchema = z.object({
  kind: z.enum(['essential', 'pinned', 'regular']),
  spaceId: z.string().nullable(),
  folderId: z.string().nullable(),
  order: z.number(),
  private: z.boolean().optional()
})

export const spacesSchema = z.object({
  spaces: z.array(spaceSchema),
  folders: z.array(folderSchema),
  placements: z.record(z.string(), placementSchema),
  activeSpaceId: z.string(),
  activeTabIdBySpace: z.record(z.string(), z.string().nullable())
})

export interface SpacesSlice {
  spaces: Space[]
  folders: Folder[]
  placements: Record<string, Placement>
  activeSpaceId: string
  activeTabIdBySpace: Record<string, string | null>
}

export function projectSpacesForPersistence(slice: SpacesSlice): SpacesSlice {
  const placements: Record<string, Placement> = {}
  for (const [tabId, placement] of Object.entries(slice.placements)) {
    if (placement.private) {
      continue
    }
    placements[tabId] = placement
  }
  const activeTabIdBySpace: Record<string, string | null> = {}
  for (const [spaceId, tabId] of Object.entries(slice.activeTabIdBySpace)) {
    activeTabIdBySpace[spaceId] = tabId && placements[tabId] ? tabId : null
  }
  return {
    spaces: slice.spaces,
    folders: slice.folders,
    placements,
    activeSpaceId: slice.activeSpaceId,
    activeTabIdBySpace
  }
}

export function pinnedResetPatch(
  record: Pick<TabRecord, 'url' | 'pinnedUrl' | 'title' | 'favicon' | 'pinnedFavicon' | 'history'>
): { url: string; history: null; title: string; favicon: string } | null {
  const pinnedUrl = record.pinnedUrl
  if (!pinnedUrl) {
    return null
  }
  const sameUrl = record.url === pinnedUrl
  if (sameUrl && record.history === null) {
    return null
  }
  const title = sameUrl ? record.title : ''
  let favicon = ''
  if (sameUrl) {
    favicon = record.favicon
    if (favicon === '') {
      favicon = record.pinnedFavicon
    }
  } else if (record.pinnedFavicon !== '') {
    favicon = record.pinnedFavicon
  } else if (sameOrigin(record.url, pinnedUrl)) {
    favicon = record.favicon
  }
  return { url: pinnedUrl, history: null, title, favicon }
}

export function moveSpace(slice: SpacesSlice, spaceId: string, beforeSpaceId: string | null): boolean {
  const fromIndex = slice.spaces.findIndex((space) => space.id === spaceId)
  if (fromIndex < 0) {
    return false
  }
  let targetIndex = slice.spaces.length
  if (beforeSpaceId !== null) {
    targetIndex = slice.spaces.findIndex((space) => space.id === beforeSpaceId)
    if (targetIndex < 0) {
      return false
    }
  }
  const [space] = slice.spaces.splice(fromIndex, 1)
  if (targetIndex > fromIndex) {
    targetIndex -= 1
  }
  slice.spaces.splice(targetIndex, 0, space)
  return true
}

export function createDefaultSpaces(): SpacesSlice {
  return {
    spaces: [],
    folders: [],
    placements: {},
    activeSpaceId: '',
    activeTabIdBySpace: {}
  }
}

export function isSibling(placement: Placement, kind: TabKind, spaceId: string | null, folderId: string | null): boolean {
  return placement.kind === kind && placement.spaceId === spaceId && placement.folderId === folderId
}

export function siblingIds(slice: SpacesSlice, kind: TabKind, spaceId: string | null, folderId: string | null): string[] {
  const entries = Object.entries(slice.placements).filter(([, placement]) => isSibling(placement, kind, spaceId, folderId))
  entries.sort((a, b) => {
    if (a[1].order !== b[1].order) {
      return a[1].order - b[1].order
    }
    return a[0].localeCompare(b[0])
  })
  return entries.map(([tabId]) => tabId)
}

function assignRootOrders(slice: SpacesSlice, items: RootItem[]): void {
  items.forEach((item, index) => {
    if (item.type === 'folder') {
      const folder = slice.folders.find((candidate) => candidate.id === item.id)
      if (folder) {
        folder.order = index
      }
      return
    }
    const placement = slice.placements[item.id]
    if (placement) {
      placement.order = index
    }
  })
}

export function normalizeRootOrders(slice: SpacesSlice, spaceId: string): void {
  const items = rootItems(slice.folders, slice.placements, spaceId)
  assignRootOrders(slice, items)
}

export function insertRootItem(
  slice: SpacesSlice,
  spaceId: string,
  item: RootItem,
  before: RootItem | null
): void {
  const items = rootItems(slice.folders, slice.placements, spaceId).filter((current) => {
    if (current.type !== item.type) {
      return true
    }
    return current.id !== item.id
  })
  let insertIndex = items.length
  if (before) {
    const found = items.findIndex((current) => current.type === before.type && current.id === before.id)
    if (found >= 0) {
      insertIndex = found
    }
  }
  items.splice(insertIndex, 0, item)
  assignRootOrders(slice, items)
}

export function normalizeOrders(slice: SpacesSlice, kind: TabKind, spaceId: string | null, folderId: string | null): void {
  if (kind === 'pinned' && spaceId !== null && folderId === null) {
    normalizeRootOrders(slice, spaceId)
    return
  }
  const ids = siblingIds(slice, kind, spaceId, folderId)
  ids.forEach((tabId, index) => {
    slice.placements[tabId].order = index
  })
}

export function insertPlacement(
  slice: SpacesSlice,
  tabId: string,
  kind: TabKind,
  spaceId: string | null,
  folderId: string | null,
  beforeTabId: string | null,
  beforeFolderId: string | null = null
): void {
  if (kind === 'pinned' && spaceId !== null && folderId === null) {
    slice.placements[tabId] = { kind, spaceId, folderId: null, order: 0 }
    let before: RootItem | null = null
    if (beforeTabId) {
      const placement = slice.placements[beforeTabId]
      if (placement && placement.kind === 'pinned' && placement.spaceId === spaceId && placement.folderId === null) {
        before = { type: 'tab', id: beforeTabId }
      }
    }
    if (!before && beforeFolderId) {
      const folder = slice.folders.find((item) => item.id === beforeFolderId)
      if (folder && folder.spaceId === spaceId && (folder.parentId ?? null) === null) {
        before = { type: 'folder', id: beforeFolderId }
      }
    }
    insertRootItem(slice, spaceId, { type: 'tab', id: tabId }, before)
    return
  }
  const siblings = siblingIds(slice, kind, spaceId, folderId).filter((id) => id !== tabId)
  let insertIndex = siblings.length
  if (beforeTabId) {
    const found = siblings.indexOf(beforeTabId)
    if (found >= 0) {
      insertIndex = found
    }
  }
  siblings.splice(insertIndex, 0, tabId)
  siblings.forEach((id, index) => {
    const existing = slice.placements[id]
    if (existing && isSibling(existing, kind, spaceId, folderId)) {
      existing.order = index
    }
  })
  slice.placements[tabId] = { kind, spaceId, folderId, order: insertIndex }
  normalizeOrders(slice, kind, spaceId, folderId)
}

export function removePlacement(slice: SpacesSlice, tabId: string): Placement | null {
  const placement = slice.placements[tabId]
  if (!placement) {
    return null
  }
  delete slice.placements[tabId]
  normalizeOrders(slice, placement.kind, placement.spaceId, placement.folderId)
  return placement
}

export function movePlacement(
  slice: SpacesSlice,
  tabId: string,
  kind: TabKind,
  spaceId: string | null,
  folderId: string | null,
  beforeTabId: string | null,
  beforeFolderId: string | null = null
): void {
  const previous = slice.placements[tabId]
  const wasPrivate = Boolean(previous?.private)
  if (previous) {
    delete slice.placements[tabId]
    normalizeOrders(slice, previous.kind, previous.spaceId, previous.folderId)
  }
  insertPlacement(slice, tabId, kind, spaceId, folderId, beforeTabId, beforeFolderId)
  if (wasPrivate && slice.placements[tabId]) {
    slice.placements[tabId].private = true
  }
}

export function pushRecentTab(list: string[], tabId: string, cap: number): string[] {
  const next = [tabId, ...list.filter((id) => id !== tabId)]
  return next.slice(0, cap)
}

export function pickRecentTab(
  list: string[],
  currentId: string | null,
  isEligible: (tabId: string) => boolean
): string | null {
  for (const tabId of list) {
    if (tabId === currentId) {
      continue
    }
    if (!isEligible(tabId)) {
      continue
    }
    return tabId
  }
  return null
}

export function electActiveTab(
  slice: SpacesSlice,
  tabs: Record<string, TabRecord>,
  spaceId: string,
  excludeTabId: string | null,
  dockedTabId: string | null,
  isLoaded: (tabId: string) => boolean
): string | null {
  let best: string | null = null
  let bestTime = -1
  for (const [tabId, placement] of Object.entries(slice.placements)) {
    if (tabId === excludeTabId || tabId === dockedTabId) {
      continue
    }
    const inSpace = placement.kind === 'essential' || placement.spaceId === spaceId
    if (!inSpace) {
      continue
    }
    if (!isLoaded(tabId)) {
      continue
    }
    const record = tabs[tabId]
    const time = record ? record.lastActiveAt : 0
    if (time > bestTime) {
      bestTime = time
      best = tabId
    }
  }
  return best
}

function folderTabIds(slice: SpacesSlice, folderId: string): string[] {
  const entries = Object.entries(slice.placements).filter(
    ([, placement]) => placement.kind === 'pinned' && placement.folderId === folderId
  )
  entries.sort((a, b) => {
    if (a[1].order !== b[1].order) {
      return a[1].order - b[1].order
    }
    return a[0].localeCompare(b[0])
  })
  return entries.map(([tabId]) => tabId)
}

function pushFolderTabs(slice: SpacesSlice, spaceId: string, folder: Folder, result: string[]): void {
  for (const child of childFolders(slice.folders, spaceId, folder.id)) {
    pushFolderTabs(slice, spaceId, child, result)
  }
  result.push(...folderTabIds(slice, folder.id))
}

export function visibleOrder(slice: SpacesSlice, spaceId: string): string[] {
  const essentials = Object.entries(slice.placements)
    .filter(([, placement]) => placement.kind === 'essential')
    .sort((a, b) => a[1].order - b[1].order)
    .map(([tabId]) => tabId)
  const result: string[] = [...essentials]
  for (const item of rootItems(slice.folders, slice.placements, spaceId)) {
    if (item.type === 'folder') {
      const folder = slice.folders.find((candidate) => candidate.id === item.id)
      if (folder) {
        pushFolderTabs(slice, spaceId, folder, result)
      }
      continue
    }
    result.push(item.id)
  }
  const regular = Object.entries(slice.placements).filter(([, placement]) => {
    return placement.kind === 'regular' && placement.spaceId === spaceId
  })
  regular.sort((left, right) => {
    if (left[1].order !== right[1].order) {
      return left[1].order - right[1].order
    }
    return left[0].localeCompare(right[0])
  })
  for (const [tabId] of regular) {
    result.push(tabId)
  }
  return result
}
