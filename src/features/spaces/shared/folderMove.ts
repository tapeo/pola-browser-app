import type { Folder } from '@/shared/common/types'
import { canMoveFolder, childFolders } from './folderTree'

export interface FolderMovePlan {
  parentId: string | null
  beforeFolderId: string | null
  beforeTabId: string | null
}

export function planFolderMove(
  folders: Folder[],
  folderId: string,
  parentId: string | null,
  beforeFolderId: string | null,
  beforeTabId: string | null = null
): FolderMovePlan | null {
  if (beforeFolderId === folderId) {
    return null
  }
  const folder = folders.find((item) => item.id === folderId)
  if (!folder) {
    return null
  }
  if (!canMoveFolder(folders, folderId, parentId)) {
    return null
  }
  if (beforeTabId !== null && parentId !== null) {
    return null
  }
  if (beforeTabId !== null && beforeFolderId !== null) {
    return null
  }
  const siblings = childFolders(folders, folder.spaceId, parentId)
  if (beforeFolderId !== null && !siblings.some((item) => item.id === beforeFolderId)) {
    return null
  }
  if (parentId === null) {
    if (beforeTabId !== null) {
      return { parentId: null, beforeFolderId: null, beforeTabId }
    }
    return { parentId: null, beforeFolderId, beforeTabId: null }
  }
  const oldParentId = folder.parentId ?? null
  if (oldParentId === parentId) {
    const currentIds = siblings.map((item) => item.id)
    const nextIds = currentIds.filter((id) => id !== folderId)
    let insertIndex = nextIds.length
    if (beforeFolderId !== null) {
      insertIndex = nextIds.indexOf(beforeFolderId)
      if (insertIndex < 0) {
        return null
      }
    }
    nextIds.splice(insertIndex, 0, folderId)
    let changed = false
    nextIds.forEach((id, index) => {
      if (currentIds[index] !== id) {
        changed = true
      }
    })
    if (!changed) {
      return null
    }
  }
  return { parentId, beforeFolderId, beforeTabId: null }
}
