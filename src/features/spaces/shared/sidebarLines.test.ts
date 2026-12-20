import { describe, expect, it } from 'vitest'
import type { Folder, Placement } from '@/shared/common/types'
import { sidebarLines, sortedSpaceTabs, type SidebarLineInput } from './sidebarLines'

function folder(id: string, order: number, parentId: string | null = null, collapsed = false, spaceId = 's1'): Folder {
  return { id, spaceId, name: id, collapsed, order, parentId }
}

function pinned(folderId: string | null, order: number, spaceId = 's1'): Placement {
  return { kind: 'pinned', spaceId, folderId, order }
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

describe('sidebar lines', () => {
  it('walks subfolders before own tabs and root tabs last', () => {
    const folders = [folder('work', 0), folder('docs', 0, 'work'), folder('home', 1)]
    const placements = {
      a: pinned(null, 0),
      b: pinned('work', 0),
      d: pinned('docs', 0),
      c: pinned('home', 0)
    }
    const lines = sidebarLines(input(folders, placements), 's1')
    expect(lines.map((line) => line.kind + ':' + line.id)).toEqual([
      'folder:work',
      'folder:docs',
      'tab:d',
      'tab:b',
      'tab:a',
      'folder:home',
      'tab:c'
    ])
    expect(lines.map((line) => line.depth)).toEqual([0, 1, 2, 1, 0, 0, 1])
  })

  it('hides collapsed contents except the active tab', () => {
    const folders = [folder('work', 0, null, true), folder('docs', 0, 'work')]
    const placements = {
      a: pinned('docs', 0),
      b: pinned('work', 0),
      c: pinned(null, 0)
    }
    const hidden = sidebarLines(input(folders, placements, 'c'), 's1')
    expect(hidden.map((line) => line.kind + ':' + line.id)).toEqual(['folder:work', 'tab:c'])
    const shown = sidebarLines(input(folders, placements, 'a'), 's1')
    expect(shown.map((line) => line.kind + ':' + line.id)).toEqual(['folder:work', 'tab:a', 'tab:c'])
    expect(shown.map((line) => line.depth)).toEqual([0, 2, 0])
  })

  it('sorts pinned tabs by order then id and ignores other kinds', () => {
    const placements: Record<string, Placement> = {
      b: pinned(null, 1),
      a: pinned(null, 1),
      c: pinned(null, 0),
      e: { kind: 'essential', spaceId: null, folderId: null, order: 0 },
      r: { kind: 'regular', spaceId: 's1', folderId: null, order: 0 }
    }
    expect(sortedSpaceTabs(placements, { a: {}, b: {}, c: {}, e: {}, r: {} }, 's1', null)).toEqual([
      'c',
      'a',
      'b'
    ])
  })
})
