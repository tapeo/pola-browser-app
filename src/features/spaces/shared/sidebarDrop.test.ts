import { describe, expect, it } from 'vitest'
import type { Folder, Placement } from '@/shared/common/types'
import { sidebarLines, type SidebarLineInput } from './sidebarLines'
import {
  resolveFolderDrop,
  resolveTabDrop,
  type MeasuredSidebarLine
} from './sidebarDrop'

function folder(id: string, order: number, parentId: string | null = null, collapsed = false, spaceId = 's1'): Folder {
  return { id, spaceId, name: id, collapsed, order, parentId }
}

function pinned(folderId: string | null, order: number): Placement {
  return { kind: 'pinned', spaceId: 's1', folderId, order }
}

function input(
  folders: Folder[],
  placements: Record<string, Placement>,
  activeTabId: string | null = null
): SidebarLineInput {
  const tabs: Record<string, unknown> = {}
  for (const tabId of Object.keys(placements)) {
    tabs[tabId] = {}
  }
  return { folders, placements, tabs, activeTabId }
}

function measure(
  model: SidebarLineInput,
  top = 0,
  height = 28,
  gap = 0
): MeasuredSidebarLine[] {
  const lines = sidebarLines(model, 's1')
  const measured: MeasuredSidebarLine[] = []
  let y = top
  for (const line of lines) {
    measured.push({ line, top: y, bottom: y + height })
    y += height + gap
  }
  return measured
}

function rowTop(measured: MeasuredSidebarLine[], lineId: string): number {
  const found = measured.find((entry) => entry.line.id === lineId)
  if (!found) {
    throw new Error('Missing line ' + lineId)
  }
  return found.top
}

describe('tab drops on the pinned section', () => {
  const folders = [folder('work', 0), folder('docs', 0, 'work'), folder('home', 1)]
  const placements: Record<string, Placement> = {
    a: pinned(null, 0),
    b: pinned('work', 0),
    d: pinned('docs', 0),
    c: pinned('home', 0),
    r: { kind: 'regular', spaceId: 's1', folderId: null, order: 0 }
  }
  const model = input(folders, placements)
  const measured = measure(model)

  it('drops a tab on a folder heading into that folder at the end', () => {
    const y = rowTop(measured, 'work') + 14
    const plan = resolveTabDrop(model, 's1', 'r', y, measured)
    expect(plan).toEqual({
      folderId: 'work',
      beforeTabId: null,
      beforeFolderId: null,
      intoFolderId: 'work',
      mark: { lineId: 'b', edge: 'after', depth: 1 }
    })
  })

  it('drops a tab before or after another tab in its folder', () => {
    const bTop = rowTop(measured, 'b')
    const before = resolveTabDrop(model, 's1', 'r', bTop + 4, measured)
    expect(before?.folderId).toBe('work')
    expect(before?.beforeTabId).toBe('b')
    expect(before?.intoFolderId).toBe(null)
    expect(before?.mark).toEqual({ lineId: 'b', edge: 'before', depth: 1 })
    const after = resolveTabDrop(model, 's1', 'r', bTop + 24, measured)
    expect(after?.folderId).toBe('work')
    expect(after?.beforeTabId).toBe(null)
    expect(after?.mark).toEqual({ lineId: 'b', edge: 'after', depth: 1 })
  })

  it('places above the first line before the first root tab and below the last at the end', () => {
    const top = resolveTabDrop(model, 's1', 'r', -10, measured)
    expect(top).toEqual({
      folderId: null,
      beforeTabId: null,
      beforeFolderId: 'work',
      intoFolderId: null,
      mark: { lineId: 'work', edge: 'before', depth: 0 }
    })
    const bottom = resolveTabDrop(model, 's1', 'r', 10000, measured)
    expect(bottom).toEqual({
      folderId: null,
      beforeTabId: null,
      beforeFolderId: null,
      intoFolderId: null,
      mark: { lineId: 'c', edge: 'after', depth: 0 }
    })
  })

  it('returns null for a no-op or between rows', () => {
    const aTop = rowTop(measured, 'a')
    expect(resolveTabDrop(model, 's1', 'a', aTop + 10, measured)).toBe(null)
    const gapModel = measure(model, 0, 28, 4)
    const workTop = rowTop(gapModel, 'work')
    expect(resolveTabDrop(model, 's1', 'r', workTop + 30, gapModel)).toBe(null)
  })

  it('allows dropping onto an empty pinned section', () => {
    const empty = input([], { r: { kind: 'regular', spaceId: 's1', folderId: null, order: 0 } })
    expect(resolveTabDrop(empty, 's1', 'r', 0, [])).toEqual({
      folderId: null,
      beforeTabId: null,
      beforeFolderId: null,
      intoFolderId: null,
      mark: null
    })
  })
})

describe('folder drops on the pinned section', () => {
  const folders = [folder('work', 0), folder('docs', 0, 'work'), folder('home', 1)]
  const placements: Record<string, Placement> = {
    a: pinned(null, 0),
    b: pinned('work', 0),
    d: pinned('docs', 0),
    c: pinned('home', 0)
  }
  const model = input(folders, placements)
  const measured = measure(model)

  it('drops before a folder in the upper third, otherwise into it', () => {
    const workTop = rowTop(measured, 'work')
    const before = resolveFolderDrop(folders, 's1', 'home', workTop + 4, measured)
    expect(before).toEqual({
      parentId: null,
      beforeFolderId: 'work',
      beforeTabId: null,
      intoFolderId: null,
      mark: { lineId: 'work', edge: 'before', depth: 0 }
    })
    const into = resolveFolderDrop(folders, 's1', 'home', workTop + 20, measured)
    expect(into?.parentId).toBe('work')
    expect(into?.beforeFolderId).toBe(null)
    expect(into?.intoFolderId).toBe('work')
    expect(into?.mark).toEqual({ lineId: 'b', edge: 'before', depth: 1 })
  })

  it('drops onto a tab inside its folder and refuses its own subtree', () => {
    const bTop = rowTop(measured, 'b')
    const homeIntoDocs = resolveFolderDrop(folders, 's1', 'home', bTop + 10, measured)
    expect(homeIntoDocs?.parentId).toBe('work')
    expect(homeIntoDocs?.beforeFolderId).toBe(null)
    const workOverDocs = resolveFolderDrop(folders, 's1', 'work', rowTop(measured, 'docs') + 10, measured)
    expect(workOverDocs).toBe(null)
    const workOverOwnTab = resolveFolderDrop(folders, 's1', 'work', bTop + 10, measured)
    expect(workOverOwnTab).toBe(null)
  })

  it('treats the top and bottom areas as the edges of the top level', () => {
    const top = resolveFolderDrop(folders, 's1', 'home', -10, measured)
    expect(top).toEqual({
      parentId: null,
      beforeFolderId: 'work',
      beforeTabId: null,
      intoFolderId: null,
      mark: { lineId: 'work', edge: 'before', depth: 0 }
    })
    const bottom = resolveFolderDrop(folders, 's1', 'work', 10000, measured)
    expect(bottom?.parentId).toBe(null)
    expect(bottom?.beforeFolderId).toBe(null)
    expect(bottom?.mark).toEqual({ lineId: 'a', edge: 'before', depth: 0 })
  })

  it('refuses moves that change nothing or exceed the depth limit', () => {
    const homeTop = rowTop(measured, 'home')
    const shifted = resolveFolderDrop(folders, 's1', 'work', homeTop + 4, measured)
    expect(shifted?.parentId).toBe(null)
    expect(shifted?.beforeFolderId).toBe('home')
    const chain = [
      folder('f1', 0),
      folder('f2', 0, 'f1'),
      folder('f3', 0, 'f2'),
      folder('g', 1),
      folder('g1', 0, 'g'),
      folder('g2', 0, 'g1')
    ]
    const chainModel = input(chain, {})
    const chainMeasured = measure(chainModel)
    expect(resolveFolderDrop(chain, 's1', 'g', rowTop(chainMeasured, 'f3') + 20, chainMeasured)).toBe(null)
  })

  it('shows the active tab inside a collapsed folder and marks after its heading', () => {
    const collapsedFolders = [folder('work', 0, null, true), folder('home', 1)]
    const collapsedPlacements: Record<string, Placement> = {
      b: pinned('work', 0),
      c: pinned('home', 0)
    }
    const collapsedModel = input(collapsedFolders, collapsedPlacements, 'b')
    const collapsedMeasured = measure(collapsedModel)
    const lines = sidebarLines(collapsedModel, 's1')
    expect(lines.map((line) => line.kind + ':' + line.id)).toEqual([
      'folder:work',
      'tab:b',
      'folder:home',
      'tab:c'
    ])
    const plan = resolveFolderDrop(collapsedFolders, 's1', 'home', rowTop(collapsedMeasured, 'work') + 20, collapsedMeasured)
    expect(plan?.parentId).toBe('work')
    expect(plan?.mark).toEqual({ lineId: 'b', edge: 'before', depth: 1 })
  })
})
