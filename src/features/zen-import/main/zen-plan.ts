import type {
  SpacesImport,
  SpacesImportFolder,
  SpacesImportSpace,
  SpacesImportTab,
  TabKind
} from '@/shared/common/types'

import type { ZenImportCounts } from '../shared/types'
import { zenIconEmoji } from './zen-icons'
import type { ZenFolder, ZenSession } from './zen-session'

export interface ImportContext {
  spaceNames: string[]
  essentialUrls: string[]
  profileId: string
}

export interface ZenImportPlan extends SpacesImport {
  counts: ZenImportCounts
  skipped: number
}

interface PendingTab {
  kind: TabKind
  space: number | null
  folderId: string | null
  position: number
  rootOrder: number | null
  profileId: string
  url: string
  title: string
  favicon: string
  pinnedUrl: string
  lastActiveAt: number
}

interface FolderStats {
  first: number | null
  count: number
}

interface OrderItem {
  type: 'folder' | 'tab'
  id: string
  key: number
  pendingIndex: number
}

const FIRST_SPACE = 0
const MAX_FOLDER_DEPTH = 5
const MAX_FAVICON_LENGTH = 64 * 1024

function isWebUrl(value?: string): value is string {
  if (!value) {
    return false
  }
  let parsed: URL
  try {
    parsed = new URL(value)
  } catch {
    return false
  }
  return parsed.protocol === 'http:' || parsed.protocol === 'https:'
}

function fallbackTitle(url: string): string {
  const parsed = new URL(url)
  return parsed.hostname
}

function faviconFrom(tab: { image: string | null }): string {
  if (!tab.image) {
    return ''
  }
  if (!tab.image.startsWith('data:image/')) {
    return ''
  }
  if (tab.image.length > MAX_FAVICON_LENGTH) {
    return ''
  }
  return tab.image
}

function activeTime(value: number | null): number {
  if (value !== null && Number.isFinite(value)) {
    return value
  }
  return Date.now()
}

function folderBaseName(folder: ZenFolder): string {
  const trimmed = folder.name.trim()
  if (trimmed.length === 0) {
    return 'Folder'
  }
  return trimmed
}

function hasParentCycle(folderId: string, parentId: string, folderById: Map<string, ZenFolder>): boolean {
  const seen = new Set<string>()
  let currentId: string | null = parentId
  while (currentId) {
    if (currentId === folderId) {
      return true
    }
    if (seen.has(currentId)) {
      return true
    }
    seen.add(currentId)
    const node = folderById.get(currentId)
    if (!node) {
      break
    }
    currentId = node.parentId
  }
  return false
}

export function buildZenImportPlan(session: ZenSession, context: ImportContext): ZenImportPlan {
  const spaces: SpacesImportSpace[] = []
  const spaceIndexByUuid = new Map<string, number>()
  const takenNames = new Set(context.spaceNames)
  for (const space of session.spaces) {
    let name = space.name.trim()
    if (name.length === 0) {
      name = 'Space'
    }
    if (takenNames.has(name)) {
      name = `${name} (Zen)`
    }
    if (takenNames.has(name)) {
      name = `${name} (Zen)`
    }
    takenNames.add(name)
    spaceIndexByUuid.set(space.uuid, spaces.length)
    spaces.push({ name, emoji: zenIconEmoji(space.icon), defaultProfileId: context.profileId })
  }
  if (spaces.length === 0) {
    return {
      spaces: [],
      folders: [],
      tabs: [],
      counts: { spaces: 0, folders: 0, tabs: 0 },
      skipped: 0
    }
  }

  const folderById = new Map<string, ZenFolder>()
  const folderIndex = new Map<string, number>()
  session.folders.forEach((folder, index) => {
    folderById.set(folder.id, folder)
    folderIndex.set(folder.id, index)
  })
  const spaceByFolder = new Map<string, number>()
  const resolvingSpace = new Set<string>()
  const folderSpace = (folder: ZenFolder): number => {
    const cached = spaceByFolder.get(folder.id)
    if (cached !== undefined) {
      return cached
    }
    if (resolvingSpace.has(folder.id)) {
      return FIRST_SPACE
    }
    resolvingSpace.add(folder.id)
    let resolved: number | null = null
    if (folder.workspaceId) {
      const mapped = spaceIndexByUuid.get(folder.workspaceId)
      if (mapped !== undefined) {
        resolved = mapped
      }
    }
    if (resolved === null && folder.parentId) {
      const parent = folderById.get(folder.parentId)
      if (parent && parent.id !== folder.id) {
        resolved = folderSpace(parent)
      }
    }
    resolvingSpace.delete(folder.id)
    if (resolved === null) {
      resolved = FIRST_SPACE
    }
    spaceByFolder.set(folder.id, resolved)
    return resolved
  }
  const effectiveParent = new Map<string, string | null>()
  for (const folder of session.folders) {
    const parentId = folder.parentId
    if (!parentId || parentId === folder.id) {
      effectiveParent.set(folder.id, null)
      continue
    }
    const parent = folderById.get(parentId)
    if (!parent) {
      effectiveParent.set(folder.id, null)
      continue
    }
    if (folderSpace(parent) !== folderSpace(folder)) {
      effectiveParent.set(folder.id, null)
      continue
    }
    if (hasParentCycle(folder.id, parentId, folderById)) {
      effectiveParent.set(folder.id, null)
      continue
    }
    effectiveParent.set(folder.id, parentId)
  }
  const depthByFolder = new Map<string, number>()
  const resolvingDepth = new Set<string>()
  const folderDepth = (folderId: string): number => {
    const cached = depthByFolder.get(folderId)
    if (cached !== undefined) {
      return cached
    }
    if (resolvingDepth.has(folderId)) {
      return 1
    }
    resolvingDepth.add(folderId)
    const parentId = effectiveParent.get(folderId) ?? null
    let depth = 1
    if (parentId !== null) {
      depth = folderDepth(parentId) + 1
    }
    resolvingDepth.delete(folderId)
    depthByFolder.set(folderId, depth)
    return depth
  }

  const redirect = new Map<string, string>()
  for (const folder of session.folders) {
    let currentDepth = folderDepth(folder.id)
    if (currentDepth <= MAX_FOLDER_DEPTH) {
      continue
    }
    let ancestorId = folder.id
    while (currentDepth > MAX_FOLDER_DEPTH) {
      const nextId = effectiveParent.get(ancestorId) ?? null
      if (!nextId) {
        break
      }
      ancestorId = nextId
      currentDepth -= 1
    }
    if (ancestorId !== folder.id) {
      redirect.set(folder.id, ancestorId)
    }
  }

  const existingEssentials = new Set(context.essentialUrls)
  const seenUrls = new Map<string, Set<string>>()
  const containerUrls = (key: string): Set<string> => {
    let found = seenUrls.get(key)
    if (!found) {
      found = new Set<string>()
      seenUrls.set(key, found)
    }
    return found
  }
  const folderTabCounts = new Map<string, number>()
  const firstSeen = new Map<string, number>()
  const pending: PendingTab[] = []
  let skipped = session.invalidTabs

  for (let position = 0; position < session.tabs.length; position += 1) {
    const tab = session.tabs[position]
    if (tab.groupId && folderById.has(tab.groupId)) {
      const seen = firstSeen.get(tab.groupId)
      if (seen === undefined || position < seen) {
        firstSeen.set(tab.groupId, position)
      }
    }
    if (tab.empty || tab.entries.length === 0) {
      skipped += 1
      continue
    }
    let rawIndex = tab.entries.length
    if (tab.index !== undefined) {
      rawIndex = Math.floor(tab.index)
    }
    const bounded = Math.min(Math.max(rawIndex, 1), tab.entries.length)
    const entry = tab.entries[bounded - 1]
    const url = entry.url
    if (!isWebUrl(url)) {
      skipped += 1
      continue
    }
    let title = entry.title?.trim() ?? ''
    if (title.length === 0) {
      title = fallbackTitle(url)
    }
    const favicon = faviconFrom(tab)
    const lastActiveAt = activeTime(tab.lastAccessed)
    if (tab.essential) {
      if (existingEssentials.has(url)) {
        skipped += 1
        continue
      }
      const essentials = containerUrls('essential')
      if (essentials.has(url)) {
        skipped += 1
        continue
      }
      essentials.add(url)
      existingEssentials.add(url)
      pending.push({
        kind: 'essential',
        space: null,
        folderId: null,
        position,
        rootOrder: null,
        profileId: context.profileId,
        url,
        title,
        favicon,
        pinnedUrl: url,
        lastActiveAt
      })
      continue
    }
    let folder: ZenFolder | undefined
    if (tab.groupId) {
      folder = folderById.get(tab.groupId)
    }
    let space = FIRST_SPACE
    let folderId: string | null = null
    let kind: TabKind = 'regular'
    if (folder) {
      space = folderSpace(folder)
      folderId = redirect.get(folder.id) ?? folder.id
      kind = 'pinned'
    } else {
      if (tab.workspaceId) {
        const mapped = spaceIndexByUuid.get(tab.workspaceId)
        if (mapped !== undefined) {
          space = mapped
        }
      }
      if (tab.pinned) {
        kind = 'pinned'
      }
    }
    let containerKey = `space:${space}`
    if (folderId) {
      containerKey = `folder:${folderId}`
    }
    const urls = containerUrls(containerKey)
    if (urls.has(url)) {
      skipped += 1
      continue
    }
    urls.add(url)
    if (folderId) {
      const count = folderTabCounts.get(folderId) ?? 0
      folderTabCounts.set(folderId, count + 1)
    }
    let pinnedUrl = ''
    if (kind === 'pinned') {
      pinnedUrl = url
    }
    pending.push({
      kind,
      space,
      folderId,
      position,
      rootOrder: null,
      profileId: context.profileId,
      url,
      title,
      favicon,
      pinnedUrl,
      lastActiveAt
    })
  }

  const statsParent = new Map<string, string | null>()
  for (const folder of session.folders) {
    const redirected = redirect.get(folder.id)
    if (redirected !== undefined) {
      statsParent.set(folder.id, redirected)
      continue
    }
    statsParent.set(folder.id, effectiveParent.get(folder.id) ?? null)
  }
  const statsChildren = new Map<string, string[]>()
  for (const folder of session.folders) {
    const parentId = statsParent.get(folder.id) ?? null
    if (!parentId) {
      continue
    }
    const list = statsChildren.get(parentId) ?? []
    list.push(folder.id)
    statsChildren.set(parentId, list)
  }
  const statsByFolder = new Map<string, FolderStats>()
  const computingStats = new Set<string>()
  const folderStats = (folderId: string): FolderStats => {
    const cached = statsByFolder.get(folderId)
    if (cached) {
      return cached
    }
    if (computingStats.has(folderId)) {
      return { first: null, count: 0 }
    }
    computingStats.add(folderId)
    let first = firstSeen.get(folderId) ?? null
    let count = folderTabCounts.get(folderId) ?? 0
    for (const childId of statsChildren.get(folderId) ?? []) {
      const child = folderStats(childId)
      if (child.first !== null) {
        if (first === null || child.first < first) {
          first = child.first
        }
      }
      count += child.count
    }
    computingStats.delete(folderId)
    const result: FolderStats = { first, count }
    statsByFolder.set(folderId, result)
    return result
  }
  for (const folder of session.folders) {
    folderStats(folder.id)
  }

  const keptFolderIds = new Set<string>()
  for (const folder of session.folders) {
    if (redirect.has(folder.id)) {
      continue
    }
    const stats = statsByFolder.get(folder.id)
    if (!stats || stats.count === 0) {
      continue
    }
    keptFolderIds.add(folder.id)
  }
  const childrenByParent = new Map<string | null, string[]>()
  for (const folder of session.folders) {
    if (!keptFolderIds.has(folder.id)) {
      continue
    }
    const parentId = effectiveParent.get(folder.id) ?? null
    const list = childrenByParent.get(parentId) ?? []
    list.push(folder.id)
    childrenByParent.set(parentId, list)
  }
  const compareFolderIds = (left: string, right: string): number => {
    const leftFirst = statsByFolder.get(left)?.first ?? null
    const rightFirst = statsByFolder.get(right)?.first ?? null
    if (leftFirst !== null && rightFirst !== null && leftFirst !== rightFirst) {
      return leftFirst - rightFirst
    }
    if (leftFirst === null && rightFirst !== null) {
      return 1
    }
    if (leftFirst !== null && rightFirst === null) {
      return -1
    }
    return (folderIndex.get(left) ?? 0) - (folderIndex.get(right) ?? 0)
  }
  for (const ids of childrenByParent.values()) {
    ids.sort(compareFolderIds)
  }

  const rootOrderByFolder = new Map<string, number>()
  for (let space = 0; space < spaces.length; space += 1) {
    const items: OrderItem[] = []
    for (const folderId of childrenByParent.get(null) ?? []) {
      const folder = folderById.get(folderId)
      if (!folder) {
        continue
      }
      if (folderSpace(folder) !== space) {
        continue
      }
      const stats = statsByFolder.get(folderId)
      let key = Number.MAX_SAFE_INTEGER
      if (stats && stats.first !== null) {
        key = stats.first
      }
      items.push({ type: 'folder', id: folderId, key, pendingIndex: -1 })
    }
    pending.forEach((item, index) => {
      if (item.kind !== 'pinned' || item.folderId !== null || item.space !== space) {
        return
      }
      items.push({ type: 'tab', id: `pending-${index}`, key: item.position, pendingIndex: index })
    })
    items.sort((left, right) => {
      if (left.key !== right.key) {
        return left.key - right.key
      }
      if (left.type !== right.type) {
        if (left.type === 'folder') {
          return -1
        }
        return 1
      }
      return left.id.localeCompare(right.id)
    })
    items.forEach((item, index) => {
      if (item.type === 'folder') {
        rootOrderByFolder.set(item.id, index)
        return
      }
      const target = pending[item.pendingIndex]
      if (target) {
        target.rootOrder = index
      }
    })
  }

  const folders: SpacesImportFolder[] = []
  const folderPlanIndex = new Map<string, number>()
  const emitFolder = (folderId: string, parentIndex: number | null, order: number): void => {
    const folder = folderById.get(folderId)
    if (!folder) {
      return
    }
    const index = folders.length
    folderPlanIndex.set(folderId, index)
    folders.push({
      name: folderBaseName(folder),
      collapsed: folder.collapsed,
      space: folderSpace(folder),
      parent: parentIndex,
      order
    })
    const childIds = childrenByParent.get(folderId) ?? []
    childIds.forEach((childId, childIndex) => {
      emitFolder(childId, index, childIndex)
    })
  }
  const rootIds = childrenByParent.get(null) ?? []
  for (let space = 0; space < spaces.length; space += 1) {
    const spaceRoots = rootIds.filter((id) => {
      const folder = folderById.get(id)
      if (!folder) {
        return false
      }
      return folderSpace(folder) === space
    })
    spaceRoots.sort((left, right) => {
      const leftOrder = rootOrderByFolder.get(left) ?? Number.MAX_SAFE_INTEGER
      const rightOrder = rootOrderByFolder.get(right) ?? Number.MAX_SAFE_INTEGER
      if (leftOrder !== rightOrder) {
        return leftOrder - rightOrder
      }
      return (folderIndex.get(left) ?? 0) - (folderIndex.get(right) ?? 0)
    })
    for (const rootId of spaceRoots) {
      emitFolder(rootId, null, rootOrderByFolder.get(rootId) ?? 0)
    }
  }

  const tabs: SpacesImportTab[] = []
  const activeBySpace = new Map<number, { index: number; time: number }>()
  for (const item of pending) {
    let folderIndexValue: number | null = null
    if (item.folderId) {
      const mapped = folderPlanIndex.get(item.folderId)
      if (mapped !== undefined) {
        folderIndexValue = mapped
      }
    }
    tabs.push({
      profileId: item.profileId,
      url: item.url,
      title: item.title,
      favicon: item.favicon,
      pinnedUrl: item.pinnedUrl,
      lastActiveAt: item.lastActiveAt,
      kind: item.kind,
      space: item.space,
      folder: folderIndexValue,
      rootOrder: item.rootOrder,
      active: false
    })
    if (item.space !== null) {
      const current = activeBySpace.get(item.space)
      if (!current || item.lastActiveAt > current.time) {
        activeBySpace.set(item.space, { index: tabs.length - 1, time: item.lastActiveAt })
      }
    }
  }
  for (const candidate of activeBySpace.values()) {
    tabs[candidate.index].active = true
  }

  return {
    spaces,
    folders,
    tabs,
    counts: { spaces: spaces.length, folders: folders.length, tabs: tabs.length },
    skipped
  }
}
