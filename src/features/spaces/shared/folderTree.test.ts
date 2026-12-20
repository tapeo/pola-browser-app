import { describe, expect, it } from 'vitest'
import type { Folder } from '@/shared/common/types'
import {
  MAX_FOLDER_DEPTH,
  canMoveFolder,
  childFolders,
  folderDepth,
  folderDfs,
  folderPath,
  folderSubtreeIds,
  isDescendant,
  subtreeHeight
} from './folderTree'

function folder(id: string, order: number, parentId: string | null = null, spaceId = 's1'): Folder {
  return { id, spaceId, name: id, collapsed: false, order, parentId }
}

function chain(depth: number): Folder[] {
  const list: Folder[] = []
  for (let index = 1; index <= depth; index += 1) {
    let parentId: string | null = null
    if (index > 1) {
      parentId = `f${index - 1}`
    }
    list.push(folder(`f${index}`, 0, parentId))
  }
  return list
}

describe('folder tree', () => {
  it('lists children sorted per parent and space', () => {
    const folders = [
      folder('a', 1, null),
      folder('b', 0, null),
      folder('a1', 1, 'a'),
      folder('a2', 0, 'a'),
      folder('x', 0, null, 's2')
    ]
    expect(childFolders(folders, 's1', null).map((item) => item.id)).toEqual(['b', 'a'])
    expect(childFolders(folders, 's1', 'a').map((item) => item.id)).toEqual(['a2', 'a1'])
    expect(childFolders(folders, 's2', null).map((item) => item.id)).toEqual(['x'])
  })

  it('computes depth, height, subset ids and paths', () => {
    const folders = [folder('a', 0), folder('a1', 0, 'a'), folder('a1x', 0, 'a1'), folder('b', 1)]
    expect(folderDepth(folders, 'a')).toBe(1)
    expect(folderDepth(folders, 'a1x')).toBe(3)
    expect(folderDepth(folders, 'missing')).toBe(0)
    expect(subtreeHeight(folders, 'a')).toBe(3)
    expect(subtreeHeight(folders, 'b')).toBe(1)
    expect(subtreeHeight(folders, 'missing')).toBe(0)
    expect(folderSubtreeIds(folders, 'a').sort()).toEqual(['a', 'a1', 'a1x'])
    expect(folderPath(folders, 'a1x')).toEqual(['a', 'a1', 'a1x'])
    expect(folderPath(folders, 'b')).toEqual(['b'])
  })

  it('detects descendants and survives loops', () => {
    const folders = [folder('a', 0), folder('a1', 0, 'a'), folder('c', 0, 'b'), folder('b', 1, 'c')]
    expect(isDescendant(folders, 'a1', 'a')).toBe(true)
    expect(isDescendant(folders, 'b', 'a')).toBe(false)
    expect(isDescendant(folders, 'c', 'c')).toBe(true)
    expect(folderDepth(folders, 'c')).toBeGreaterThan(0)
    expect(subtreeHeight(folders, 'c')).toBeGreaterThan(0)
    expect(folderDfs(folders, 's1').map((entry) => entry.folder.id)).toEqual(['a', 'a1'])
  })

  it('checks allowed moves', () => {
    const folders = chain(MAX_FOLDER_DEPTH)
    const root = folder('x', 0)
    folders.push(root)
    expect(canMoveFolder(folders, 'missing', null)).toBe(false)
    expect(canMoveFolder(folders, 'x', 'x')).toBe(false)
    expect(canMoveFolder(folders, 'f1', 'f2')).toBe(false)
    expect(canMoveFolder(folders, 'x', 'f5')).toBe(false)
    expect(canMoveFolder(folders, 'f5', null)).toBe(true)
    expect(canMoveFolder(folders, 'f5', 'f4')).toBe(true)
    const other = folder('o', 0, null, 's2')
    folders.push(other)
    expect(canMoveFolder(folders, 'f5', 'o')).toBe(false)
    folders.push(folder('deep', 0, 'f5'))
    expect(canMoveFolder(folders, 'deep', null)).toBe(true)
    expect(canMoveFolder(folders, 'deep', 'f5')).toBe(false)
  })

  it('walks folders in sidebar order with depth', () => {
    const folders = [
      folder('a', 0),
      folder('b', 1),
      folder('a2', 1, 'a'),
      folder('a1', 0, 'a'),
      folder('b1', 0, 'b')
    ]
    const entries = folderDfs(folders, 's1')
    expect(entries.map((entry) => entry.folder.id)).toEqual(['a', 'a1', 'a2', 'b', 'b1'])
    expect(entries.map((entry) => entry.depth)).toEqual([1, 2, 2, 1, 2])
  })
})
