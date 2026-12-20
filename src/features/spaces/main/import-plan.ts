import type { SpacesImport } from '@/shared/common/types'

import { insertPlacement, normalizeRootOrders, type SpacesSlice } from './state'

export interface SpacesImportIds {
  spaces: string[]
  folders: string[]
  tabs: string[]
}

export function applyImport(draft: SpacesSlice, plan: SpacesImport, ids: SpacesImportIds): void {
  const spaceIds: string[] = []
  for (let index = 0; index < plan.spaces.length; index += 1) {
    const space = plan.spaces[index]
    const id = ids.spaces[index]
    spaceIds.push(id)
    draft.spaces.push({
      id,
      name: space.name,
      emoji: space.emoji,
      defaultProfileId: space.defaultProfileId
    })
    draft.activeTabIdBySpace[id] = null
  }
  const folderIds: string[] = []
  for (let index = 0; index < plan.folders.length; index += 1) {
    const folder = plan.folders[index]
    const id = ids.folders[index]
    let parentId: string | null = null
    if (folder.parent !== null) {
      const mapped = folderIds[folder.parent]
      if (mapped) {
        parentId = mapped
      }
    }
    folderIds.push(id)
    draft.folders.push({
      id,
      spaceId: spaceIds[folder.space],
      name: folder.name,
      collapsed: folder.collapsed,
      order: folder.order,
      parentId
    })
  }
  for (let index = 0; index < plan.tabs.length; index += 1) {
    const tab = plan.tabs[index]
    const id = ids.tabs[index]
    if (tab.kind === 'essential') {
      insertPlacement(draft, id, 'essential', null, null, null)
      continue
    }
    if (tab.space === null) {
      continue
    }
    const spaceId = spaceIds[tab.space]
    if (!spaceId) {
      continue
    }
    if (tab.folder !== null) {
      const folderId = folderIds[tab.folder]
      if (!folderId) {
        continue
      }
      insertPlacement(draft, id, 'pinned', spaceId, folderId, null)
    } else if (tab.kind === 'pinned') {
      let order = 0
      if (tab.rootOrder !== null) {
        order = tab.rootOrder
      }
      draft.placements[id] = { kind: 'pinned', spaceId, folderId: null, order }
    } else {
      insertPlacement(draft, id, tab.kind, spaceId, null, null)
    }
    if (tab.active) {
      draft.activeTabIdBySpace[spaceId] = id
    }
  }
  for (const spaceId of spaceIds) {
    normalizeRootOrders(draft, spaceId)
  }
}
