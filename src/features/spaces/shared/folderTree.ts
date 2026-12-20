import type { Folder } from '@/shared/common/types'

export const MAX_FOLDER_DEPTH = 5

function compareFolders(a: Folder, b: Folder): number {
  if (a.order !== b.order) {
    return a.order - b.order
  }
  return a.id.localeCompare(b.id)
}

export function childFolders(folders: Folder[], spaceId: string, parentId: string | null): Folder[] {
  return folders
    .filter((folder) => folder.spaceId === spaceId && (folder.parentId ?? null) === parentId)
    .sort(compareFolders)
}

export function folderDepth(folders: Folder[], folderId: string): number {
  const map = new Map(folders.map((folder) => [folder.id, folder]))
  let depth = 0
  let current = map.get(folderId)
  const seen = new Set<string>()
  while (current && !seen.has(current.id)) {
    seen.add(current.id)
    depth += 1
    const parentId = current.parentId ?? null
    if (parentId === null) {
      break
    }
    current = map.get(parentId)
  }
  return depth
}

function childrenMap(folders: Folder[]): Map<string | null, Folder[]> {
  const map = new Map<string | null, Folder[]>()
  for (const folder of folders) {
    const parentId = folder.parentId ?? null
    const list = map.get(parentId) ?? []
    list.push(folder)
    map.set(parentId, list)
  }
  for (const list of map.values()) {
    list.sort(compareFolders)
  }
  return map
}

export function subtreeHeight(folders: Folder[], folderId: string): number {
  const folder = folders.find((item) => item.id === folderId)
  if (!folder) {
    return 0
  }
  const map = childrenMap(folders)
  const seen = new Set<string>()
  const height = (id: string): number => {
    if (seen.has(id)) {
      return 1
    }
    seen.add(id)
    let tallest = 0
    for (const child of map.get(id) ?? []) {
      const childHeight = height(child.id)
      if (childHeight > tallest) {
        tallest = childHeight
      }
    }
    seen.delete(id)
    return tallest + 1
  }
  return height(folderId)
}

export function isDescendant(folders: Folder[], candidateId: string, ancestorId: string): boolean {
  const map = new Map(folders.map((folder) => [folder.id, folder]))
  let current = map.get(candidateId)
  const seen = new Set<string>()
  while (current) {
    if (seen.has(current.id)) {
      return false
    }
    seen.add(current.id)
    const parentId = current.parentId ?? null
    if (parentId === null) {
      return false
    }
    if (parentId === ancestorId) {
      return true
    }
    current = map.get(parentId)
  }
  return false
}

export function canMoveFolder(folders: Folder[], folderId: string, targetParentId: string | null): boolean {
  const folder = folders.find((item) => item.id === folderId)
  if (!folder) {
    return false
  }
  if (targetParentId === folderId) {
    return false
  }
  if (targetParentId !== null) {
    const parent = folders.find((item) => item.id === targetParentId)
    if (!parent) {
      return false
    }
    if (parent.spaceId !== folder.spaceId) {
      return false
    }
    if (isDescendant(folders, targetParentId, folderId)) {
      return false
    }
  }
  const parentDepth = targetParentId === null ? 0 : folderDepth(folders, targetParentId)
  const height = subtreeHeight(folders, folderId)
  return parentDepth + height <= MAX_FOLDER_DEPTH
}

export function folderPath(folders: Folder[], folderId: string): string[] {
  const map = new Map(folders.map((folder) => [folder.id, folder]))
  const names: string[] = []
  const seen = new Set<string>()
  let current = map.get(folderId)
  while (current && !seen.has(current.id)) {
    seen.add(current.id)
    names.unshift(current.name)
    const parentId = current.parentId ?? null
    if (parentId === null) {
      break
    }
    current = map.get(parentId)
  }
  return names
}

export function folderDfs(folders: Folder[], spaceId: string): { folder: Folder; depth: number }[] {
  const result: { folder: Folder; depth: number }[] = []
  const visited = new Set<string>()
  const visit = (parentId: string | null, depth: number): void => {
    for (const folder of childFolders(folders, spaceId, parentId)) {
      if (visited.has(folder.id)) {
        continue
      }
      visited.add(folder.id)
      result.push({ folder, depth })
      visit(folder.id, depth + 1)
    }
  }
  visit(null, 1)
  return result
}

export function folderSubtreeIds(folders: Folder[], folderId: string): string[] {
  const map = childrenMap(folders)
  const result: string[] = []
  const visited = new Set<string>()
  const visit = (id: string): void => {
    if (visited.has(id)) {
      return
    }
    visited.add(id)
    result.push(id)
    for (const child of map.get(id) ?? []) {
      visit(child.id)
    }
  }
  visit(folderId)
  return result
}
