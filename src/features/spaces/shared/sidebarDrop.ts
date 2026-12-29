import type { Folder } from '@/shared/common/types'
import { folderSubtreeIds } from './folderTree'
import { planFolderMove } from './folderMove'
import { rootItems } from './rootOrder'
import { sortedSpaceTabs, type SidebarLine, type SidebarLineInput } from './sidebarLines'

export type SidebarDropAxis = 'vertical' | 'horizontal'

export interface MeasuredSidebarLine {
  line: SidebarLine
  top: number
  bottom: number
}

export type DropMarkEdge = 'before' | 'after'

export interface DropMark {
  lineId: string
  edge: DropMarkEdge
  depth: number
}

export interface TabDropPlan {
  folderId: string | null
  beforeTabId: string | null
  beforeFolderId: string | null
  mark: DropMark | null
  intoFolderId: string | null
}

export interface FolderDropPlan {
  parentId: string | null
  beforeFolderId: string | null
  beforeTabId: string | null
  mark: DropMark | null
  intoFolderId: string | null
}

function sameIds(left: string[], right: string[]): boolean {
  if (left.length !== right.length) {
    return false
  }
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) {
      return false
    }
  }
  return true
}

function rootLineKeys(lines: MeasuredSidebarLine[]): string[] {
  const keys: string[] = []
  for (const entry of lines) {
    if (entry.line.depth === 0) {
      keys.push(entry.line.kind + ':' + entry.line.id)
    }
  }
  return keys
}

function findRootLine(
  lines: MeasuredSidebarLine[],
  startIndex: number,
  skipTabId: string | null
): MeasuredSidebarLine | null {
  let index = startIndex
  while (index < lines.length) {
    const entry = lines[index]
    if (skipTabId !== null && entry.line.kind === 'tab' && entry.line.id === skipTabId) {
      index += 1
      continue
    }
    if (entry.line.depth === 0) {
      return entry
    }
    index += 1
  }
  return null
}
function beforeIdForAnchor(
  siblings: string[],
  draggedTabId: string,
  anchor: string | null,
  after: boolean
): string | null | undefined {
  if (anchor === null) {
    return null
  }
  const without = siblings.filter((id) => id !== draggedTabId)
  const index = without.indexOf(anchor)
  if (index < 0) {
    return undefined
  }
  if (!after) {
    return anchor
  }
  if (index + 1 < without.length) {
    return without[index + 1]
  }
  return null
}

function tabDropMark(
  measured: MeasuredSidebarLine[],
  folderId: string | null,
  anchor: string | null,
  after: boolean
): DropMark | null {
  if (anchor !== null) {
    const hit = measured.find((entry) => entry.line.kind === 'tab' && entry.line.id === anchor)
    if (!hit) {
      return null
    }
    let edge: DropMarkEdge = 'before'
    if (after) {
      edge = 'after'
    }
    return { lineId: anchor, edge, depth: hit.line.depth }
  }
  if (folderId !== null) {
    const parentIndex = measured.findIndex((entry) => entry.line.kind === 'folder' && entry.line.id === folderId)
    if (parentIndex < 0) {
      return null
    }
    const parentLine = measured[parentIndex]
    const children: MeasuredSidebarLine[] = []
    for (let index = parentIndex + 1; index < measured.length; index += 1) {
      if (measured[index].line.depth <= parentLine.line.depth) {
        break
      }
      children.push(measured[index])
    }
    if (children.length > 0) {
      const last = children[children.length - 1]
      return { lineId: last.line.id, edge: 'after', depth: parentLine.line.depth + 1 }
    }
    return { lineId: parentLine.line.id, edge: 'after', depth: parentLine.line.depth + 1 }
  }
  if (measured.length === 0) {
    return null
  }
  const last = measured[measured.length - 1]
  return { lineId: last.line.id, edge: 'after', depth: 0 }
}

function tabMoveChangesOrder(
  input: SidebarLineInput,
  spaceId: string,
  draggedTabId: string,
  folderId: string | null,
  beforeTabId: string | null,
  beforeFolderId: string | null
): boolean {
  const current = input.placements[draggedTabId]
  if (!current) {
    return false
  }
  if (current.kind !== 'pinned' || current.spaceId !== spaceId) {
    return true
  }
  const currentFolderId = current.folderId ?? null
  if (folderId !== null) {
    if (currentFolderId !== folderId) {
      return true
    }
    const currentIds = sortedSpaceTabs(input.placements, input.tabs, spaceId, folderId)
    const nextIds = currentIds.filter((id) => id !== draggedTabId)
    let insertIndex = nextIds.length
    if (beforeTabId !== null) {
      insertIndex = nextIds.indexOf(beforeTabId)
      if (insertIndex < 0) {
        return false
      }
    }
    nextIds.splice(insertIndex, 0, draggedTabId)
    return !sameIds(currentIds, nextIds)
  }
  if (currentFolderId !== null) {
    return true
  }
  const items = rootItems(input.folders, input.placements, spaceId)
  const currentKeys = items.map((item) => item.type + ':' + item.id)
  const remaining = items.filter((item) => {
    if (item.type === 'tab' && item.id === draggedTabId) {
      return false
    }
    return true
  })
  let insertIndex = remaining.length
  if (beforeTabId !== null) {
    const found = remaining.findIndex((item) => item.type === 'tab' && item.id === beforeTabId)
    if (found < 0) {
      return false
    }
    insertIndex = found
  } else if (beforeFolderId !== null) {
    const found = remaining.findIndex((item) => item.type === 'folder' && item.id === beforeFolderId)
    if (found < 0) {
      return false
    }
    insertIndex = found
  }
  const nextKeys = remaining.map((item) => item.type + ':' + item.id)
  nextKeys.splice(insertIndex, 0, 'tab:' + draggedTabId)
  return !sameIds(currentKeys, nextKeys)
}

export function resolveTabDrop(
  input: SidebarLineInput,
  spaceId: string,
  draggedTabId: string,
  y: number,
  measured: MeasuredSidebarLine[]
): TabDropPlan | null {
  if (!input.placements[draggedTabId] || !input.tabs[draggedTabId]) {
    return null
  }
  let folderId: string | null = null
  let beforeTabId: string | null = null
  let beforeFolderId: string | null = null
  let intoFolderId: string | null = null
  let mark: DropMark | null = null
  if (measured.length === 0) {
    if (!tabMoveChangesOrder(input, spaceId, draggedTabId, folderId, beforeTabId, beforeFolderId)) {
      return null
    }
    return { folderId, beforeTabId, beforeFolderId, mark, intoFolderId }
  }
  const first = measured[0]
  const last = measured[measured.length - 1]
  if (y < first.top) {
    const firstRoot = findRootLine(measured, 0, draggedTabId)
    if (firstRoot) {
      mark = { lineId: firstRoot.line.id, edge: 'before', depth: 0 }
      if (firstRoot.line.kind === 'folder') {
        beforeFolderId = firstRoot.line.id
      } else {
        beforeTabId = firstRoot.line.id
      }
    }
  } else if (y > last.bottom) {
    mark = tabDropMark(measured, null, null, false)
  } else {
    const hit = measured.find((entry) => {
      if (entry.line.kind === 'tab' && entry.line.id === draggedTabId) {
        return false
      }
      return y >= entry.top && y <= entry.bottom
    })
    if (!hit) {
      return null
    }
    if (hit.line.kind === 'folder') {
      const folder = input.folders.find((item) => item.id === hit.line.id)
      if (!folder || folder.spaceId !== spaceId) {
        return null
      }
      const parentId = folder.parentId ?? null
      const height = hit.bottom - hit.top
      const topLimit = hit.top + height / 3
      const bottomLimit = hit.bottom - height / 3
      if (parentId === null && y < topLimit) {
        beforeFolderId = folder.id
        mark = { lineId: hit.line.id, edge: 'before', depth: 0 }
      } else if (parentId === null && folder.collapsed && y > bottomLimit) {
        const index = measured.indexOf(hit)
        const next = findRootLine(measured, index + 1, draggedTabId)
        if (next) {
          if (next.line.kind === 'folder') {
            beforeFolderId = next.line.id
          } else {
            beforeTabId = next.line.id
          }
        }
        mark = { lineId: hit.line.id, edge: 'after', depth: 0 }
      } else {
        folderId = folder.id
        intoFolderId = folder.id
        mark = tabDropMark(measured, folder.id, null, false)
      }
    } else if (hit.line.folderId !== null) {
      const targetFolderId = hit.line.folderId
      const siblings = sortedSpaceTabs(input.placements, input.tabs, spaceId, targetFolderId)
      const mid = hit.top + (hit.bottom - hit.top) / 2
      let after = false
      if (y > mid) {
        after = true
      }
      const before = beforeIdForAnchor(siblings, draggedTabId, hit.line.id, after)
      if (before === undefined) {
        return null
      }
      folderId = targetFolderId
      beforeTabId = before
      mark = tabDropMark(measured, targetFolderId, hit.line.id, after)
    } else {
      const mid = hit.top + (hit.bottom - hit.top) / 2
      if (y <= mid) {
        beforeTabId = hit.line.id
        mark = { lineId: hit.line.id, edge: 'before', depth: 0 }
      } else {
        const index = measured.indexOf(hit)
        const next = findRootLine(measured, index + 1, draggedTabId)
        if (next) {
          if (next.line.kind === 'folder') {
            beforeFolderId = next.line.id
          } else {
            beforeTabId = next.line.id
          }
        }
        mark = { lineId: hit.line.id, edge: 'after', depth: 0 }
      }
    }
  }
  if (!tabMoveChangesOrder(input, spaceId, draggedTabId, folderId, beforeTabId, beforeFolderId)) {
    return null
  }
  return { folderId, beforeTabId, beforeFolderId, mark, intoFolderId }
}

function folderBelongsToSubtree(line: SidebarLine, subtree: Set<string>): boolean {
  if (line.kind === 'folder') {
    return subtree.has(line.id)
  }
  if (line.folderId === null) {
    return false
  }
  return subtree.has(line.folderId)
}

function folderDropMark(
  lines: MeasuredSidebarLine[],
  parentId: string | null,
  beforeFolderId: string | null,
  beforeTabId: string | null
): DropMark | null {
  if (beforeTabId !== null) {
    const hit = lines.find((entry) => entry.line.kind === 'tab' && entry.line.id === beforeTabId)
    if (!hit) {
      return null
    }
    return { lineId: beforeTabId, edge: 'before', depth: hit.line.depth }
  }
  if (beforeFolderId !== null) {
    const hit = lines.find((entry) => entry.line.kind === 'folder' && entry.line.id === beforeFolderId)
    if (!hit) {
      return null
    }
    return { lineId: beforeFolderId, edge: 'before', depth: hit.line.depth }
  }
  if (parentId !== null) {
    const parentIndex = lines.findIndex((entry) => entry.line.kind === 'folder' && entry.line.id === parentId)
    if (parentIndex < 0) {
      return null
    }
    const parent = lines[parentIndex]
    const children: MeasuredSidebarLine[] = []
    for (let index = parentIndex + 1; index < lines.length; index += 1) {
      if (lines[index].line.depth <= parent.line.depth) {
        break
      }
      children.push(lines[index])
    }
    const firstOwnTab = children.find(
      (entry) => entry.line.kind === 'tab' && entry.line.folderId === parentId
    )
    if (firstOwnTab) {
      return { lineId: firstOwnTab.line.id, edge: 'before', depth: firstOwnTab.line.depth }
    }
    if (children.length > 0) {
      const last = children[children.length - 1]
      return { lineId: last.line.id, edge: 'after', depth: parent.line.depth + 1 }
    }
    return { lineId: parent.line.id, edge: 'after', depth: parent.line.depth + 1 }
  }
  const firstRootTab = lines.find(
    (entry) => entry.line.kind === 'tab' && entry.line.folderId === null
  )
  if (firstRootTab) {
    return { lineId: firstRootTab.line.id, edge: 'before', depth: 0 }
  }
  if (lines.length === 0) {
    return null
  }
  const last = lines[lines.length - 1]
  return { lineId: last.line.id, edge: 'after', depth: 0 }
}

export function resolveFolderDrop(
  folders: Folder[],
  spaceId: string,
  draggedFolderId: string,
  y: number,
  measured: MeasuredSidebarLine[]
): FolderDropPlan | null {
  const spaceFolders = folders.filter((folder) => folder.spaceId === spaceId)
  const dragged = spaceFolders.find((folder) => folder.id === draggedFolderId)
  if (!dragged) {
    return null
  }
  const subtree = new Set(folderSubtreeIds(spaceFolders, draggedFolderId))
  const lines = measured.filter((entry) => !folderBelongsToSubtree(entry.line, subtree))
  let parentId: string | null = null
  let beforeFolderId: string | null = null
  let beforeTabId: string | null = null
  if (lines.length === 0) {
    const plan = planFolderMove(spaceFolders, draggedFolderId, null, null, null)
    if (!plan) {
      return null
    }
    return {
      parentId: plan.parentId,
      beforeFolderId: plan.beforeFolderId,
      beforeTabId: plan.beforeTabId,
      mark: null,
      intoFolderId: null
    }
  }
  const first = lines[0]
  const last = lines[lines.length - 1]
  if (y < first.top) {
    const firstRoot = lines.find((entry) => entry.line.depth === 0)
    if (firstRoot) {
      if (firstRoot.line.kind === 'folder') {
        beforeFolderId = firstRoot.line.id
      } else {
        beforeTabId = firstRoot.line.id
      }
    }
  } else if (y > last.bottom) {
    parentId = null
    beforeFolderId = null
    beforeTabId = null
  } else {
    const hit = lines.find((entry) => y >= entry.top && y <= entry.bottom)
    if (!hit) {
      return null
    }
    if (hit.line.kind === 'folder') {
      const folder = hit.line.folder
      if (subtree.has(folder.id)) {
        return null
      }
      const height = hit.bottom - hit.top
      if (y < hit.top + height / 3) {
        parentId = folder.parentId ?? null
        beforeFolderId = folder.id
      } else {
        parentId = folder.id
        beforeFolderId = null
      }
    } else if (hit.line.folderId !== null) {
      parentId = hit.line.folderId
      if (subtree.has(parentId)) {
        return null
      }
      beforeFolderId = null
      beforeTabId = null
    } else {
      const mid = hit.top + (hit.bottom - hit.top) / 2
      if (y <= mid) {
        parentId = null
        beforeTabId = hit.line.id
        beforeFolderId = null
      } else {
        const index = lines.indexOf(hit)
        const next = findRootLine(lines, index + 1, null)
        parentId = null
        if (next) {
          if (next.line.kind === 'folder') {
            beforeFolderId = next.line.id
          } else {
            beforeTabId = next.line.id
          }
        }
      }
    }
  }
  const plan = planFolderMove(spaceFolders, draggedFolderId, parentId, beforeFolderId, beforeTabId)
  if (!plan) {
    return null
  }
  if (plan.parentId === null) {
    const currentRoots = rootLineKeys(measured)
    const desired: string[] = []
    for (const key of currentRoots) {
      if (key === 'folder:' + draggedFolderId) {
        continue
      }
      desired.push(key)
    }
    let insertIndex = desired.length
    if (plan.beforeTabId !== null) {
      const found = desired.indexOf('tab:' + plan.beforeTabId)
      if (found < 0) {
        return null
      }
      insertIndex = found
    } else if (plan.beforeFolderId !== null) {
      const found = desired.indexOf('folder:' + plan.beforeFolderId)
      if (found < 0) {
        return null
      }
      insertIndex = found
    }
    desired.splice(insertIndex, 0, 'folder:' + draggedFolderId)
    if (sameIds(desired, currentRoots)) {
      return null
    }
  }
  const mark = folderDropMark(lines, plan.parentId, plan.beforeFolderId, plan.beforeTabId)
  let intoFolderId: string | null = null
  if (plan.parentId !== null && plan.beforeFolderId === null) {
    intoFolderId = plan.parentId
  }
  return {
    parentId: plan.parentId,
    beforeFolderId: plan.beforeFolderId,
    beforeTabId: plan.beforeTabId,
    mark,
    intoFolderId
  }
}
