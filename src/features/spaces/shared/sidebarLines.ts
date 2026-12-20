import type { Folder, Placement } from '@/shared/common/types'
import { childFolders, folderDepth } from './folderTree'
import { rootItems } from './rootOrder'

export interface SidebarFolderLine {
  kind: 'folder'
  id: string
  depth: number
  folder: Folder
}

export interface SidebarTabLine {
  kind: 'tab'
  id: string
  depth: number
  folderId: string | null
}

export type SidebarLine = SidebarFolderLine | SidebarTabLine

export interface SidebarLineInput {
  folders: Folder[]
  placements: Record<string, Placement>
  tabs: Record<string, unknown>
  activeTabId: string | null
}

export interface SidebarTabEntry {
  tabId: string
  placement: Placement
}

export function sortedSpaceTabs(
  placements: Record<string, Placement>,
  tabs: Record<string, unknown>,
  spaceId: string,
  folderId: string | null
): string[] {
  const entries: SidebarTabEntry[] = []
  for (const [tabId, placement] of Object.entries(placements)) {
    if (!tabs[tabId]) {
      continue
    }
    if (placement.kind !== 'pinned' || placement.spaceId !== spaceId) {
      continue
    }
    if ((placement.folderId ?? null) !== folderId) {
      continue
    }
    entries.push({ tabId, placement })
  }
  entries.sort((left, right) => {
    if (left.placement.order !== right.placement.order) {
      return left.placement.order - right.placement.order
    }
    return left.tabId.localeCompare(right.tabId)
  })
  return entries.map((entry) => entry.tabId)
}

function folderLineDepth(folders: Folder[], folderId: string): number {
  return folderDepth(folders, folderId) - 1
}

export function sidebarLines(input: SidebarLineInput, spaceId: string): SidebarLine[] {
  const lines: SidebarLine[] = []
  const spaceFolders = input.folders.filter((folder) => folder.spaceId === spaceId)

  const visitFolder = (folder: Folder, folded: boolean): void => {
    const depth = folderLineDepth(spaceFolders, folder.id)
    if (!folded) {
      lines.push({ kind: 'folder', id: folder.id, depth, folder })
    }
    const children = childFolders(spaceFolders, spaceId, folder.id)
    for (const child of children) {
      visitFolder(child, folded || folder.collapsed)
    }
    const isFolded = folded || folder.collapsed
    for (const tabId of sortedSpaceTabs(input.placements, input.tabs, spaceId, folder.id)) {
      if (!isFolded || tabId === input.activeTabId) {
        lines.push({ kind: 'tab', id: tabId, depth: depth + 1, folderId: folder.id })
      }
    }
  }

  for (const item of rootItems(input.folders, input.placements, spaceId)) {
    if (item.type === 'folder') {
      const folder = spaceFolders.find((candidate) => candidate.id === item.id)
      if (folder) {
        visitFolder(folder, false)
      }
      continue
    }
    if (!input.tabs[item.id]) {
      continue
    }
    lines.push({ kind: 'tab', id: item.id, depth: 0, folderId: null })
  }
  return lines
}
