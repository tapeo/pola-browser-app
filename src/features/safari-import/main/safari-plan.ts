import type {
  SpacesImport,
  SpacesImportFolder,
  SpacesImportSpace,
  SpacesImportTab
} from '@/shared/common/types'

import type { SafariImportCounts } from '../shared/types'
import type { SafariBookmarks, SafariNode } from './safari-bookmarks'
import { safariFaviconFor, type SafariFavicons } from './safari-icons'

export interface SafariImportContext {
  spaceNames: string[]
  profileId: string
  now: number
  favicons?: SafariFavicons
}

export interface SafariImportPlan extends SpacesImport {
  counts: SafariImportCounts
  skipped: number
  truncated: number
  spaceName: string
}

interface FolderNode {
  kind: 'folder'
  title: string
  children: TreeNode[]
}

interface BookmarkNode {
  kind: 'bookmark'
  title: string
  url: string
}

type TreeNode = FolderNode | BookmarkNode

interface FolderDraft {
  key: string
  name: string
  parent: FolderDraft | null
  hasTabs: boolean
  order: number
}

interface RootFolderEntry {
  kind: 'folder'
  folder: FolderDraft
}

interface RootTabEntry {
  kind: 'tab'
  tab: SpacesImportTab
}

type RootEntry = RootFolderEntry | RootTabEntry

const SPACE_BASE_NAME = 'Safari'
const SPACE_EMOJI = '🧭'
const MAX_FOLDER_DEPTH = 5
const MAX_BOOKMARKS = 2000
const FALLBACK_FOLDER_NAME = 'Folder'
const MENU_FOLDER_TITLE = 'Bookmarks Menu'
const ROOT_CONTAINER_KEY = 'root'

function toTreeNodes(nodes: SafariNode[], containerDepth: number): TreeNode[] {
  const result: TreeNode[] = []
  for (const node of nodes) {
    if (node.kind === 'bookmark') {
      result.push({ kind: 'bookmark', title: node.title, url: node.url })
      continue
    }
    const folderDepth = containerDepth + 1
    if (folderDepth > MAX_FOLDER_DEPTH) {
      const flattened = toTreeNodes(node.children, containerDepth)
      result.push(...flattened)
      continue
    }
    result.push({ kind: 'folder', title: node.title, children: toTreeNodes(node.children, folderDepth) })
  }
  return result
}

function rootNodesFor(bookmarks: SafariBookmarks): TreeNode[] {
  const roots: TreeNode[] = []
  roots.push(...toTreeNodes(bookmarks.favorites, 0))
  if (bookmarks.menu.length > 0) {
    roots.push({
      kind: 'folder',
      title: MENU_FOLDER_TITLE,
      children: toTreeNodes(bookmarks.menu, 1)
    })
  }
  roots.push(...toTreeNodes(bookmarks.others, 0))
  return roots
}

function spaceNameFor(taken: Set<string>): string {
  if (!taken.has(SPACE_BASE_NAME)) {
    return SPACE_BASE_NAME
  }
  let suffix = 2
  while (taken.has(`${SPACE_BASE_NAME} ${suffix}`)) {
    suffix += 1
  }
  return `${SPACE_BASE_NAME} ${suffix}`
}

function normalizeUrl(raw: string): string | null {
  const trimmed = raw.trim()
  if (trimmed.length === 0) {
    return null
  }
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return null
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null
  }
  return parsed.href
}

function titleFor(node: BookmarkNode, href: string): string {
  const trimmed = node.title.trim()
  if (trimmed.length > 0) {
    return trimmed
  }
  return new URL(href).hostname
}

function folderNameFor(title: string): string {
  const trimmed = title.trim()
  if (trimmed.length > 0) {
    return trimmed
  }
  return FALLBACK_FOLDER_NAME
}

export function buildSafariImportPlan(
  bookmarks: SafariBookmarks,
  context: SafariImportContext
): SafariImportPlan {
  const takenNames = new Set(context.spaceNames)
  const spaceName = spaceNameFor(takenNames)
  const roots = rootNodesFor(bookmarks)
  const containerUrls = new Map<string, Set<string>>()
  const tabs: SpacesImportTab[] = []
  const tabFolders: (FolderDraft | null)[] = []
  const folderDrafts: FolderDraft[] = []
  const rootEntries: RootEntry[] = []
  let skipped = 0
  let truncated = 0
  let folderCounter = 0

  const urlsFor = (key: string): Set<string> => {
    let found = containerUrls.get(key)
    if (!found) {
      found = new Set<string>()
      containerUrls.set(key, found)
    }
    return found
  }

  const markHasTabs = (folder: FolderDraft): void => {
    let current: FolderDraft | null = folder
    while (current) {
      current.hasTabs = true
      current = current.parent
    }
  }

  const addBookmark = (
    node: BookmarkNode,
    folder: FolderDraft | null,
    containerKey: string
  ): SpacesImportTab | null => {
    const href = normalizeUrl(node.url)
    if (href === null) {
      skipped += 1
      return null
    }
    const seen = urlsFor(containerKey)
    if (seen.has(href)) {
      skipped += 1
      return null
    }
    if (tabs.length >= MAX_BOOKMARKS) {
      truncated += 1
      return null
    }
    seen.add(href)
    const tab: SpacesImportTab = {
      profileId: context.profileId,
      url: href,
      title: titleFor(node, href),
      favicon: safariFaviconFor(context.favicons, href),
      pinnedUrl: href,
      lastActiveAt: context.now,
      kind: 'pinned',
      space: 0,
      folder: null,
      rootOrder: null,
      active: false
    }
    tabs.push(tab)
    if (folder) {
      markHasTabs(folder)
      tabFolders.push(folder)
    } else {
      tabFolders.push(null)
      rootEntries.push({ kind: 'tab', tab })
    }
    return tab
  }

  const createFolder = (node: FolderNode, parent: FolderDraft | null): FolderDraft => {
    folderCounter += 1
    const draft: FolderDraft = {
      key: `folder:${folderCounter}`,
      name: folderNameFor(node.title),
      parent,
      hasTabs: false,
      order: 0
    }
    folderDrafts.push(draft)
    if (parent === null) {
      rootEntries.push({ kind: 'folder', folder: draft })
    }
    return draft
  }

  const processItems = (items: TreeNode[], folder: FolderDraft | null, containerKey: string): void => {
    for (const item of items) {
      if (item.kind === 'bookmark') {
        addBookmark(item, folder, containerKey)
        continue
      }
      const draft = createFolder(item, folder)
      processItems(item.children, draft, draft.key)
    }
  }

  processItems(roots, null, ROOT_CONTAINER_KEY)

  const keptFolders = folderDrafts.filter((draft) => draft.hasTabs)
  const folderIndex = new Map<FolderDraft, number>()
  keptFolders.forEach((draft, index) => {
    folderIndex.set(draft, index)
  })
  tabs.forEach((tab, index) => {
    const draft = tabFolders[index]
    if (!draft) {
      return
    }
    const mapped = folderIndex.get(draft)
    if (mapped !== undefined) {
      tab.folder = mapped
    }
  })

  const keptRootEntries = rootEntries.filter((entry) => {
    if (entry.kind === 'folder') {
      return entry.folder.hasTabs
    }
    return true
  })
  keptRootEntries.forEach((entry, index) => {
    if (entry.kind === 'folder') {
      entry.folder.order = index
      return
    }
    entry.tab.rootOrder = index
  })
  const siblingCounts = new Map<FolderDraft, number>()
  for (const draft of keptFolders) {
    if (draft.parent === null) {
      continue
    }
    const next = siblingCounts.get(draft.parent) ?? 0
    draft.order = next
    siblingCounts.set(draft.parent, next + 1)
  }

  const folders: SpacesImportFolder[] = keptFolders.map((draft) => {
    let parentIndex: number | null = null
    if (draft.parent) {
      const mapped = folderIndex.get(draft.parent)
      if (mapped !== undefined) {
        parentIndex = mapped
      }
    }
    return {
      name: draft.name,
      collapsed: true,
      space: 0,
      parent: parentIndex,
      order: draft.order
    }
  })

  const counts: SafariImportCounts = { bookmarks: tabs.length, folders: folders.length }
  if (tabs.length === 0) {
    return { spaces: [], folders: [], tabs: [], counts, skipped, truncated, spaceName }
  }
  const space: SpacesImportSpace = {
    name: spaceName,
    emoji: SPACE_EMOJI,
    defaultProfileId: context.profileId
  }
  return {
    spaces: [space],
    folders,
    tabs,
    counts,
    skipped,
    truncated,
    spaceName
  }
}
