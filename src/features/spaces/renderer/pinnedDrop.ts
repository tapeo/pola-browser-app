import type { Folder, ViewState } from '@/shared/common/types'
import { sidebarLines, type SidebarLine } from '../shared/sidebarLines'
import {
  resolveFolderDrop,
  resolveTabDrop,
  type DropMark,
  type FolderDropPlan,
  type MeasuredSidebarLine,
  type SidebarDropAxis,
  type TabDropPlan
} from '../shared/sidebarDrop'
import { getDraggingFolder, getDraggingTab } from './drag'

export type DropPlanState =
  | { kind: 'tab'; itemId: string; plan: TabDropPlan }
  | { kind: 'folder'; itemId: string; plan: FolderDropPlan }

function sameMark(left: DropMark | null, right: DropMark | null): boolean {
  if (left === null && right === null) {
    return true
  }
  if (left === null || right === null) {
    return false
  }
  return left.lineId === right.lineId && left.edge === right.edge && left.depth === right.depth
}

export function sameDropPlan(left: DropPlanState | null, right: DropPlanState | null): boolean {
  if (left === null && right === null) {
    return true
  }
  if (left === null || right === null) {
    return false
  }
  if (left.kind !== right.kind || left.itemId !== right.itemId) {
    return false
  }
  if (left.plan.intoFolderId !== right.plan.intoFolderId) {
    return false
  }
  if (!sameMark(left.plan.mark, right.plan.mark)) {
    return false
  }
  if (left.kind === 'tab' && right.kind === 'tab') {
    return (
      left.plan.folderId === right.plan.folderId &&
      left.plan.beforeTabId === right.plan.beforeTabId &&
      left.plan.beforeFolderId === right.plan.beforeFolderId
    )
  }
  if (left.kind === 'folder' && right.kind === 'folder') {
    return (
      left.plan.parentId === right.plan.parentId &&
      left.plan.beforeFolderId === right.plan.beforeFolderId &&
      left.plan.beforeTabId === right.plan.beforeTabId
    )
  }
  return false
}

function measureSidebarLines(
  container: HTMLElement,
  lines: SidebarLine[],
  axis: SidebarDropAxis
): MeasuredSidebarLine[] {
  const rects = new Map<string, DOMRect>()
  const elements = container.querySelectorAll<HTMLElement>('[data-line-kind][data-line-id]')
  for (const element of elements) {
    const kind = element.getAttribute('data-line-kind')
    const id = element.getAttribute('data-line-id')
    if (!kind || !id) {
      continue
    }
    rects.set(kind + ':' + id, element.getBoundingClientRect())
  }
  const measured: MeasuredSidebarLine[] = []
  for (const line of lines) {
    const rect = rects.get(line.kind + ':' + line.id)
    if (!rect) {
      continue
    }
    let start = rect.top
    let end = rect.bottom
    if (axis === 'horizontal') {
      start = rect.left
      end = rect.right
    }
    measured.push({ line, top: start - 0.5, bottom: end + 0.5 })
  }
  return measured
}

export function resolvePinnedDropPlan(
  container: HTMLElement | null,
  view: ViewState,
  spaceFolders: Folder[],
  spaceId: string,
  client: number,
  axis: SidebarDropAxis = 'vertical'
): DropPlanState | null {
  if (!container) {
    return null
  }
  const lines = sidebarLines(view, spaceId)
  const measured = measureSidebarLines(container, lines, axis)
  const draggingFolder = getDraggingFolder()
  if (draggingFolder) {
    const plan = resolveFolderDrop(spaceFolders, spaceId, draggingFolder, client, measured)
    if (!plan) {
      return null
    }
    return { kind: 'folder', itemId: draggingFolder, plan }
  }
  const draggingTab = getDraggingTab()
  if (draggingTab) {
    const plan = resolveTabDrop(view, spaceId, draggingTab, client, measured)
    if (!plan) {
      return null
    }
    return { kind: 'tab', itemId: draggingTab, plan }
  }
  return null
}
