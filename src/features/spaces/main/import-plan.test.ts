import { describe, expect, it } from 'vitest'
import type { SpacesImport } from '@/shared/common/types'

import { applyImport } from './import-plan'
import { createDefaultSpaces, insertPlacement } from './state'

function existingSlice() {
  const slice = createDefaultSpaces()
  slice.spaces.push({ id: 's0', name: 'Personal', emoji: '🏠', defaultProfileId: 'p1' })
  slice.activeSpaceId = 's0'
  slice.activeTabIdBySpace.s0 = null
  insertPlacement(slice, 't0', 'essential', null, null, null)
  return slice
}

function plan(): SpacesImport {
  return {
    spaces: [
      { name: 'Work', emoji: '💼', defaultProfileId: 'p1' },
      { name: 'Home', emoji: '🏠', defaultProfileId: 'p1' }
    ],
    folders: [
      { name: 'F1', collapsed: false, space: 0, parent: null, order: 0 },
      { name: 'F2', collapsed: true, space: 0, parent: null, order: 2 },
      { name: 'G1', collapsed: false, space: 1, parent: null, order: 0 }
    ],
    tabs: [
      {
        profileId: 'p1',
        url: 'https://essential.test/',
        title: 'Essential',
        favicon: '',
        pinnedUrl: 'https://essential.test/',
        lastActiveAt: 1,
        kind: 'essential',
        space: null,
        folder: null,
        rootOrder: null,
        active: false
      },
      {
        profileId: 'p1',
        url: 'https://pinned.test/',
        title: 'Pinned',
        favicon: '',
        pinnedUrl: 'https://pinned.test/',
        lastActiveAt: 5,
        kind: 'pinned',
        space: 0,
        folder: null,
        rootOrder: 1,
        active: true
      },
      {
        profileId: 'p1',
        url: 'https://folder.test/',
        title: 'Folder tab',
        favicon: '',
        pinnedUrl: 'https://folder.test/',
        lastActiveAt: 2,
        kind: 'pinned',
        space: 0,
        folder: 0,
        rootOrder: null,
        active: false
      },
      {
        profileId: 'p1',
        url: 'https://regular.test/',
        title: 'Regular',
        favicon: '',
        pinnedUrl: '',
        lastActiveAt: 9,
        kind: 'regular',
        space: 1,
        folder: null,
        rootOrder: null,
        active: true
      }
    ]
  }
}

const IDS = {
  spaces: ['sp1', 'sp2'],
  folders: ['fd1', 'fd2', 'fd3'],
  tabs: ['tb1', 'tb2', 'tb3', 'tb4']
}

describe('spaces import application', () => {
  it('appends spaces, folders, placements and active tabs without touching existing state', () => {
    const slice = existingSlice()
    applyImport(slice, plan(), IDS)

    expect(slice.spaces.map((space) => space.id)).toEqual(['s0', 'sp1', 'sp2'])
    expect(slice.spaces[1]).toEqual({ id: 'sp1', name: 'Work', emoji: '💼', defaultProfileId: 'p1' })
    expect(slice.spaces[2]).toEqual({ id: 'sp2', name: 'Home', emoji: '🏠', defaultProfileId: 'p1' })

    expect(slice.folders).toEqual([
      { id: 'fd1', spaceId: 'sp1', name: 'F1', collapsed: false, order: 0, parentId: null },
      { id: 'fd2', spaceId: 'sp1', name: 'F2', collapsed: true, order: 2, parentId: null },
      { id: 'fd3', spaceId: 'sp2', name: 'G1', collapsed: false, order: 0, parentId: null }
    ])

    expect(slice.placements.t0).toEqual({ kind: 'essential', spaceId: null, folderId: null, order: 0 })
    expect(slice.placements.tb1).toEqual({ kind: 'essential', spaceId: null, folderId: null, order: 1 })
    expect(slice.placements.tb2).toEqual({ kind: 'pinned', spaceId: 'sp1', folderId: null, order: 1 })
    expect(slice.placements.tb3).toEqual({ kind: 'pinned', spaceId: 'sp1', folderId: 'fd1', order: 0 })
    expect(slice.placements.tb4).toEqual({ kind: 'regular', spaceId: 'sp2', folderId: null, order: 0 })

    expect(slice.activeSpaceId).toBe('s0')
    expect(slice.activeTabIdBySpace.sp1).toBe('tb2')
    expect(slice.activeTabIdBySpace.sp2).toBe('tb4')
    expect(slice.activeTabIdBySpace.s0).toBeNull()
  })

  it('keeps existing tabs order inside a container', () => {
    const slice = existingSlice()
    insertPlacement(slice, 'old', 'pinned', 's0', null, null)
    const data = plan()
    data.spaces = [{ name: 'Only', emoji: '🌐', defaultProfileId: 'p1' }]
    data.folders = []
    data.tabs = [
      {
        profileId: 'p1',
        url: 'https://new.test/',
        title: 'New',
        favicon: '',
        pinnedUrl: 'https://new.test/',
        lastActiveAt: 3,
        kind: 'pinned',
        space: 0,
        folder: null,
        rootOrder: 0,
        active: true
      }
    ]
    applyImport(slice, data, { spaces: ['spx'], folders: [], tabs: ['tbx'] })
    expect(slice.placements.tbx).toEqual({ kind: 'pinned', spaceId: 'spx', folderId: null, order: 0 })
    expect(slice.placements.old).toEqual({ kind: 'pinned', spaceId: 's0', folderId: null, order: 0 })
  })
})
