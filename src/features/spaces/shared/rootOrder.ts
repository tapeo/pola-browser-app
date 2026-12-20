import type { Folder, Placement } from '@/shared/common/types'

export type RootItem = { type: 'folder'; id: string } | { type: 'tab'; id: string }

function rootOrderFor(
  item: RootItem,
  folders: Folder[],
  placements: Record<string, Placement>
): number {
  if (item.type === 'folder') {
    const folder = folders.find((candidate) => candidate.id === item.id)
    if (folder) {
      return folder.order
    }
    return Number.MAX_SAFE_INTEGER
  }
  const placement = placements[item.id]
  if (placement) {
    return placement.order
  }
  return Number.MAX_SAFE_INTEGER
}

export function compareRootItems(
  left: RootItem,
  right: RootItem,
  folders: Folder[],
  placements: Record<string, Placement>
): number {
  const leftOrder = rootOrderFor(left, folders, placements)
  const rightOrder = rootOrderFor(right, folders, placements)
  if (leftOrder !== rightOrder) {
    return leftOrder - rightOrder
  }
  if (left.type !== right.type) {
    if (left.type === 'folder') {
      return -1
    }
    return 1
  }
  return left.id.localeCompare(right.id)
}

export function rootItems(
  folders: Folder[],
  placements: Record<string, Placement>,
  spaceId: string
): RootItem[] {
  const items: RootItem[] = []
  for (const folder of folders) {
    if (folder.spaceId === spaceId && (folder.parentId ?? null) === null) {
      items.push({ type: 'folder', id: folder.id })
    }
  }
  for (const [tabId, placement] of Object.entries(placements)) {
    if (placement.kind === 'pinned' && placement.spaceId === spaceId && placement.folderId === null) {
      items.push({ type: 'tab', id: tabId })
    }
  }
  items.sort((left, right) => compareRootItems(left, right, folders, placements))
  return items
}

export function sameRootItem(left: RootItem | null, right: RootItem | null): boolean {
  if (!left || !right) {
    return false
  }
  return left.type === right.type && left.id === right.id
}
