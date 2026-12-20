import type { Folder } from '@/shared/common/types'
import { canMoveFolder, childFolders } from '../shared/folderTree'
import { rootItems, type RootItem } from '../shared/rootOrder'
import {
  normalizeOrders,
  normalizeRootOrders,
  siblingIds,
  type SpacesSlice
} from './state'

function rootKey(item: RootItem): string {
  return `${item.type}:${item.id}`
}

function sameRootOrder(left: string[], right: string[]): boolean {
  if (left.length !== right.length) {
    return false
  }
  return left.every((value, index) => value === right[index])
}

export function normalizeFolderOrders(slice: SpacesSlice, spaceId: string, parentId: string | null): void {
  if (parentId === null) {
    normalizeRootOrders(slice, spaceId)
    return
  }
  childFolders(slice.folders, spaceId, parentId).forEach((folder, index) => {
    folder.order = index
  })
}

export function moveFolder(
  slice: SpacesSlice,
  folderId: string,
  beforeFolderId: string | null,
  parentId?: string | null,
  beforeTabId?: string | null
): boolean {
  if (beforeFolderId === folderId) {
    return false
  }
  const folder = slice.folders.find((item) => item.id === folderId)
  if (!folder) {
    return false
  }
  let targetParentId: string | null = folder.parentId ?? null
  if (parentId !== undefined) {
    targetParentId = parentId
  }
  if (!canMoveFolder(slice.folders, folderId, targetParentId)) {
    return false
  }
  const spaceId = folder.spaceId
  let targetBeforeTabId: string | null = null
  if (beforeTabId !== undefined && beforeTabId !== null) {
    if (targetParentId !== null) {
      return false
    }
    const placement = slice.placements[beforeTabId]
    if (!placement || placement.kind !== 'pinned' || placement.spaceId !== spaceId || placement.folderId !== null) {
      return false
    }
    targetBeforeTabId = beforeTabId
  }
  const oldParentId = folder.parentId ?? null
  if (targetParentId === null) {
    let before: RootItem | null = null
    if (targetBeforeTabId) {
      before = { type: 'tab', id: targetBeforeTabId }
    } else if (beforeFolderId !== null) {
      const targetFolder = slice.folders.find((item) => item.id === beforeFolderId)
      if (!targetFolder || targetFolder.spaceId !== spaceId || (targetFolder.parentId ?? null) !== null) {
        return false
      }
      before = { type: 'folder', id: beforeFolderId }
    }
    const items = rootItems(slice.folders, slice.placements, spaceId)
    const remaining = items.filter((item) => {
      if (item.type === 'folder' && item.id === folderId) {
        return false
      }
      return true
    })
    let insertIndex = remaining.length
    if (before) {
      const found = remaining.findIndex((item) => item.type === before.type && item.id === before.id)
      if (found < 0) {
        return false
      }
      insertIndex = found
    }
    const desired = [...remaining]
    desired.splice(insertIndex, 0, { type: 'folder', id: folderId })
    const currentKeys = items.map(rootKey)
    const desiredKeys = desired.map(rootKey)
    if (oldParentId === null && sameRootOrder(currentKeys, desiredKeys)) {
      return false
    }
    folder.parentId = null
    desired.forEach((item, index) => {
      if (item.type === 'folder') {
        const target = slice.folders.find((candidate) => candidate.id === item.id)
        if (target) {
          target.order = index
        }
        return
      }
      const placement = slice.placements[item.id]
      if (placement) {
        placement.order = index
      }
    })
    if (oldParentId !== null) {
      normalizeFolderOrders(slice, spaceId, oldParentId)
    }
    normalizeRootOrders(slice, spaceId)
    return true
  }
  const siblings = childFolders(slice.folders, spaceId, targetParentId)
  if (beforeFolderId !== null && !siblings.some((item) => item.id === beforeFolderId)) {
    return false
  }
  const currentIds = siblings.map((item) => item.id)
  const nextIds = currentIds.filter((id) => id !== folderId)
  let insertIndex = nextIds.length
  if (beforeFolderId !== null) {
    insertIndex = nextIds.indexOf(beforeFolderId)
    if (insertIndex < 0) {
      return false
    }
  }
  nextIds.splice(insertIndex, 0, folderId)
  if (oldParentId === targetParentId) {
    let changed = false
    nextIds.forEach((id, index) => {
      if (currentIds[index] !== id) {
        changed = true
      }
    })
    if (!changed) {
      return false
    }
  }
  folder.parentId = targetParentId
  nextIds.forEach((id, index) => {
    const item = slice.folders.find((candidate) => candidate.id === id)
    if (item) {
      item.order = index
    }
  })
  if (oldParentId !== targetParentId) {
    normalizeFolderOrders(slice, spaceId, oldParentId)
  }
  normalizeFolderOrders(slice, spaceId, targetParentId)
  return true
}

export function deleteFolderInState(slice: SpacesSlice, folderId: string): boolean {
  const folder = slice.folders.find((item) => item.id === folderId)
  if (!folder) {
    return false
  }
  const spaceId = folder.spaceId
  const parentId = folder.parentId ?? null
  const children = childFolders(slice.folders, spaceId, folderId)
  const directTabs = Object.entries(slice.placements)
    .filter(([, placement]) => placement.folderId === folderId)
    .sort((left, right) => {
      if (left[1].order !== right[1].order) {
        return left[1].order - right[1].order
      }
      return left[0].localeCompare(right[0])
    })
    .map(([tabId]) => tabId)
  if (parentId === null) {
    const oldRoots = rootItems(slice.folders, slice.placements, spaceId)
    for (const child of children) {
      child.parentId = null
    }
    slice.folders = slice.folders.filter((item) => item.id !== folderId)
    for (const tabId of directTabs) {
      slice.placements[tabId].folderId = null
    }
    const desired: RootItem[] = []
    for (const item of oldRoots) {
      if (item.type === 'folder' && item.id === folderId) {
        for (const child of children) {
          desired.push({ type: 'folder', id: child.id })
        }
        for (const tabId of directTabs) {
          desired.push({ type: 'tab', id: tabId })
        }
        continue
      }
      desired.push(item)
    }
    desired.forEach((item, index) => {
      if (item.type === 'folder') {
        const target = slice.folders.find((candidate) => candidate.id === item.id)
        if (target) {
          target.order = index
        }
        return
      }
      slice.placements[item.id].order = index
    })
    normalizeRootOrders(slice, spaceId)
    return true
  }
  const siblings = childFolders(slice.folders, spaceId, parentId)
  const reordered: string[] = []
  for (const sibling of siblings) {
    if (sibling.id === folderId) {
      for (const child of children) {
        reordered.push(child.id)
      }
    } else {
      reordered.push(sibling.id)
    }
  }
  for (const child of children) {
    child.parentId = parentId
  }
  slice.folders = slice.folders.filter((item) => item.id !== folderId)
  for (const id of reordered) {
    const item = slice.folders.find((candidate) => candidate.id === id)
    if (item) {
      item.order = reordered.indexOf(id)
    }
  }
  normalizeFolderOrders(slice, spaceId, parentId)
  if (directTabs.length > 0) {
    const existing = siblingIds(slice, 'pinned', spaceId, parentId)
    const nextIds = [...existing, ...directTabs]
    nextIds.forEach((tabId, index) => {
      slice.placements[tabId].folderId = parentId
      slice.placements[tabId].order = index
    })
    normalizeOrders(slice, 'pinned', spaceId, parentId)
  }
  return true
}

export function repairFolderTree(slice: SpacesSlice): boolean {
  let changed = false
  const map = new Map(slice.folders.map((folder) => [folder.id, folder]))
  for (const folder of slice.folders) {
    if (folder.parentId === undefined) {
      folder.parentId = null
      changed = true
    }
    if (folder.parentId === null) {
      continue
    }
    const parent = map.get(folder.parentId)
    let valid = false
    if (parent && parent.id !== folder.id && parent.spaceId === folder.spaceId) {
      valid = true
      const seen = new Set<string>()
      let current: Folder | undefined = parent
      while (current) {
        if (current.id === folder.id) {
          valid = false
          break
        }
        if (seen.has(current.id)) {
          valid = false
          break
        }
        seen.add(current.id)
        const nextId = current.parentId ?? null
        if (nextId === null) {
          break
        }
        if (nextId === current.id) {
          valid = false
          break
        }
        current = map.get(nextId)
      }
    }
    if (!valid) {
      folder.parentId = null
      changed = true
    }
  }
  const parentsBySpace = new Map<string, Set<string | null>>()
  for (const space of slice.spaces) {
    parentsBySpace.set(space.id, new Set([null]))
  }
  for (const folder of slice.folders) {
    let set = parentsBySpace.get(folder.spaceId)
    if (!set) {
      set = new Set([null])
      parentsBySpace.set(folder.spaceId, set)
    }
    set.add(folder.parentId ?? null)
    set.add(folder.id)
  }
  const folderById = new Map(slice.folders.map((folder) => [folder.id, folder]))
  const movedGroups: { spaceId: string; folderId: string | null }[] = []
  for (const [, placement] of Object.entries(slice.placements)) {
    if (placement.folderId === null) {
      continue
    }
    const folder = folderById.get(placement.folderId)
    let valid = false
    if (folder && placement.spaceId !== null && folder.spaceId === placement.spaceId) {
      valid = true
    }
    if (!valid) {
      placement.folderId = null
      changed = true
      if (placement.spaceId !== null) {
        movedGroups.push({ spaceId: placement.spaceId, folderId: null })
      }
    }
  }
  for (const group of movedGroups) {
    normalizeOrders(slice, 'pinned', group.spaceId, group.folderId)
  }
  for (const [, placement] of Object.entries(slice.placements)) {
    if (placement.spaceId === null) {
      continue
    }
    let set = parentsBySpace.get(placement.spaceId)
    if (!set) {
      set = new Set([null])
      parentsBySpace.set(placement.spaceId, set)
    }
    set.add(null)
  }
  const ordersBefore = new Map<string, number>()
  for (const folder of slice.folders) {
    ordersBefore.set(`folder:${folder.id}`, folder.order)
  }
  for (const [tabId, placement] of Object.entries(slice.placements)) {
    ordersBefore.set(`tab:${tabId}`, placement.order)
  }
  for (const [spaceId, parents] of parentsBySpace) {
    for (const parentId of parents) {
      if (parentId === null) {
        normalizeRootOrders(slice, spaceId)
        continue
      }
      const group = childFolders(slice.folders, spaceId, parentId)
      group.forEach((folder, index) => {
        folder.order = index
      })
    }
  }
  for (const folder of slice.folders) {
    if (ordersBefore.get(`folder:${folder.id}`) !== folder.order) {
      changed = true
    }
  }
  for (const [tabId, placement] of Object.entries(slice.placements)) {
    if (ordersBefore.get(`tab:${tabId}`) !== placement.order) {
      changed = true
    }
  }
  return changed
}

function migrateSpacesV1ToV2(data: unknown): unknown {
  if (!data || typeof data !== 'object') {
    return data
  }
  const record = data as { folders?: unknown }
  if (!Array.isArray(record.folders)) {
    return data
  }
  const folders = record.folders.map((item) => {
    if (item && typeof item === 'object') {
      const folder = item as Record<string, unknown>
      if (folder.parentId === undefined) {
        return { ...folder, parentId: null }
      }
    }
    return item
  })
  return { ...record, folders }
}

function migrateSpacesV2ToV3(data: unknown): unknown {
  if (!data || typeof data !== 'object') {
    return data
  }
  const record = data as { folders?: unknown; placements?: unknown }
  const placementsValue = record.placements
  if (!placementsValue || typeof placementsValue !== 'object' || Array.isArray(placementsValue)) {
    return data
  }
  const placements = placementsValue as Record<string, unknown>
  const rootFolderCounts = new Map<string, number>()
  if (Array.isArray(record.folders)) {
    for (const item of record.folders) {
      if (!item || typeof item !== 'object') {
        continue
      }
      const folder = item as Record<string, unknown>
      if (typeof folder.spaceId !== 'string') {
        continue
      }
      if (folder.parentId !== null && folder.parentId !== undefined) {
        continue
      }
      const count = rootFolderCounts.get(folder.spaceId) ?? 0
      rootFolderCounts.set(folder.spaceId, count + 1)
    }
  }
  const groups = new Map<string, [string, Record<string, unknown>][]>()
  const nextPlacements: Record<string, unknown> = { ...placements }
  for (const [tabId, value] of Object.entries(placements)) {
    if (!value || typeof value !== 'object') {
      continue
    }
    const placement = value as Record<string, unknown>
    if (placement.kind !== 'pinned' || placement.folderId !== null || typeof placement.spaceId !== 'string') {
      continue
    }
    const list = groups.get(placement.spaceId) ?? []
    list.push([tabId, placement])
    groups.set(placement.spaceId, list)
  }
  for (const [spaceId, entries] of groups) {
    const rootCount = rootFolderCounts.get(spaceId) ?? 0
    entries.sort((left, right) => {
      let leftOrder = 0
      let rightOrder = 0
      if (typeof left[1].order === 'number') {
        leftOrder = left[1].order
      }
      if (typeof right[1].order === 'number') {
        rightOrder = right[1].order
      }
      if (leftOrder !== rightOrder) {
        return leftOrder - rightOrder
      }
      return left[0].localeCompare(right[0])
    })
    entries.forEach(([tabId, placement], index) => {
      nextPlacements[tabId] = { ...placement, order: rootCount + index }
    })
  }
  return { ...record, placements: nextPlacements }
}

export function migrateSpacesSlice(version: number, data: unknown): unknown {
  let next = data
  if (version < 2) {
    next = migrateSpacesV1ToV2(next)
  }
  if (version < 3) {
    next = migrateSpacesV2ToV3(next)
  }
  return next
}
