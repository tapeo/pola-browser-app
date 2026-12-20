import type {
  SpacesImport,
  SpacesImportFolder,
  SpacesImportSpace,
  SpacesImportTab
} from '@/shared/common/types'

import type { ArcImportCounts } from '../shared/types'
import { arcSpaceEmoji } from './arc-icons'
import type { ArcNode, ArcSidebar, ArcTabNode } from './arc-sidebar'

export interface ArcImportContext {
  spaceNames: string[]
  essentialUrls: string[]
  profileId: string
  now: number
}

export interface ArcImportPlan extends SpacesImport {
  counts: ArcImportCounts
  skipped: number
  truncated: number
}

interface FolderDraft {
  key: string
  name: string
  parent: FolderDraft | null
  depth: number
  space: number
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

const MAX_FOLDER_DEPTH = 5
const MAX_TABS = 2000
const FALLBACK_SPACE_NAME = 'Space'
const FALLBACK_FOLDER_NAME = 'Folder'

function spaceNameFor(base: string, taken: Set<string>): string {
  if (!taken.has(base)) {
    return base
  }
  const first = `${base} (Arc)`
  if (!taken.has(first)) {
    return first
  }
  let suffix = 2
  while (taken.has(`${base} (Arc ${suffix})`)) {
    suffix += 1
  }
  return `${base} (Arc ${suffix})`
}

function folderNameFor(title: string): string {
  const trimmed = title.trim()
  if (trimmed.length === 0) {
    return FALLBACK_FOLDER_NAME
  }
  return trimmed
}

export function buildArcImportPlan(sidebar: ArcSidebar, profileKey: string, context: ArcImportContext): ArcImportPlan {
  const spaces: SpacesImportSpace[] = []
  const folders: SpacesImportFolder[] = []
  const tabs: SpacesImportTab[] = []
  const tabFolders: (FolderDraft | null)[] = []
  const folderDrafts: FolderDraft[] = []
  const rootEntriesBySpace: RootEntry[][] = []
  const containerUrls = new Map<string, Set<string>>()
  const takenNames = new Set(context.spaceNames)
  const seenEssentials = new Set(context.essentialUrls)
  let skipped = sidebar.favoritesInvalidByProfile.get(profileKey) ?? 0
  let truncated = 0
  let folderCounter = 0
  let favoriteCount = 0

  const urlsFor = (key: string): Set<string> => {
    let found = containerUrls.get(key)
    if (!found) {
      found = new Set<string>()
      containerUrls.set(key, found)
    }
    return found
  }

  const favorites = sidebar.favoritesByProfile.get(profileKey) ?? []
  for (const favorite of favorites) {
    if (seenEssentials.has(favorite.url)) {
      skipped += 1
      continue
    }
    if (tabs.length >= MAX_TABS) {
      truncated += 1
      continue
    }
    seenEssentials.add(favorite.url)
    tabs.push({
      profileId: context.profileId,
      url: favorite.url,
      title: favorite.title,
      favicon: '',
      pinnedUrl: favorite.url,
      lastActiveAt: context.now,
      kind: 'essential',
      space: null,
      folder: null,
      rootOrder: null,
      active: false
    })
    tabFolders.push(null)
    favoriteCount += 1
  }

  const selectedSpaces = sidebar.spaces.filter((space) => space.profile === profileKey)
  for (const arcSpace of selectedSpaces) {
    let baseName = arcSpace.title.trim()
    if (baseName.length === 0) {
      baseName = FALLBACK_SPACE_NAME
    }
    const name = spaceNameFor(baseName, takenNames)
    takenNames.add(name)
    const spaceIndex = spaces.length
    const rootEntries: RootEntry[] = []
    rootEntriesBySpace.push(rootEntries)
    spaces.push({
      name,
      emoji: arcSpaceEmoji(arcSpace.emoji, arcSpace.icon),
      defaultProfileId: context.profileId
    })
    skipped += arcSpace.invalidTabs
    const spaceContainerKey = `space:${spaceIndex}`

    const markHasTabs = (folder: FolderDraft): void => {
      let current: FolderDraft | null = folder
      while (current) {
        current.hasTabs = true
        current = current.parent
      }
    }

    const addPinnedTab = (node: ArcTabNode, folder: FolderDraft | null, containerKey: string): void => {
      const seen = urlsFor(containerKey)
      if (seen.has(node.url)) {
        skipped += 1
        return
      }
      if (tabs.length >= MAX_TABS) {
        truncated += 1
        return
      }
      seen.add(node.url)
      const tab: SpacesImportTab = {
        profileId: context.profileId,
        url: node.url,
        title: node.title,
        favicon: '',
        pinnedUrl: node.url,
        lastActiveAt: context.now,
        kind: 'pinned',
        space: spaceIndex,
        folder: null,
        rootOrder: null,
        active: false
      }
      tabs.push(tab)
      tabFolders.push(folder)
      if (folder) {
        markHasTabs(folder)
      } else {
        rootEntries.push({ kind: 'tab', tab })
      }
    }

    const processNodes = (nodes: ArcNode[], folder: FolderDraft | null, containerKey: string): void => {
      for (const node of nodes) {
        if (node.kind === 'tab') {
          addPinnedTab(node, folder, containerKey)
          continue
        }
        let parentDepth = 0
        if (folder) {
          parentDepth = folder.depth
        }
        if (parentDepth + 1 > MAX_FOLDER_DEPTH) {
          processNodes(node.children, folder, containerKey)
          continue
        }
        folderCounter += 1
        const draft: FolderDraft = {
          key: `folder:${folderCounter}`,
          name: folderNameFor(node.title),
          parent: folder,
          depth: parentDepth + 1,
          space: spaceIndex,
          hasTabs: false,
          order: 0
        }
        folderDrafts.push(draft)
        if (folder === null) {
          rootEntries.push({ kind: 'folder', folder: draft })
        }
        processNodes(node.children, draft, draft.key)
      }
    }

    processNodes(arcSpace.pinned, null, spaceContainerKey)
  }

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
  for (const entries of rootEntriesBySpace) {
    const keptEntries = entries.filter((entry) => {
      if (entry.kind === 'folder') {
        return entry.folder.hasTabs
      }
      return true
    })
    keptEntries.forEach((entry, index) => {
      if (entry.kind === 'folder') {
        entry.folder.order = index
        return
      }
      entry.tab.rootOrder = index
    })
  }
  const siblingCounts = new Map<FolderDraft, number>()
  for (const draft of keptFolders) {
    if (draft.parent === null) {
      continue
    }
    const next = siblingCounts.get(draft.parent) ?? 0
    draft.order = next
    siblingCounts.set(draft.parent, next + 1)
  }
  for (const draft of keptFolders) {
    let parentIndex: number | null = null
    if (draft.parent) {
      const mapped = folderIndex.get(draft.parent)
      if (mapped !== undefined) {
        parentIndex = mapped
      }
    }
    folders.push({
      name: draft.name,
      collapsed: true,
      space: draft.space,
      parent: parentIndex,
      order: draft.order
    })
  }

  const counts: ArcImportCounts = {
    spaces: spaces.length,
    folders: folders.length,
    tabs: tabs.length - favoriteCount,
    favorites: favoriteCount
  }
  return { spaces, folders, tabs, counts, skipped, truncated }
}
