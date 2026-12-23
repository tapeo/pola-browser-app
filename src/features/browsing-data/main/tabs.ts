import { runWithWindowContext } from '@/features/shell/main'
import { getTabManagers } from '@/features/tabs/main'

import { affectedTabs, type ClearScope, type TabCandidate } from './selection'

type Manager = ReturnType<typeof getTabManagers>[number]

export interface VisibleTab {
  manager: Manager
  tabId: string
}

function visibleTabIds(manager: Manager): Set<string> {
  const active = manager.getActiveTabIdForWindow(manager.windowId)
  const visible = new Set<string>()
  const shown = [active, manager.getDockedTabIdForWindow(manager.windowId)]
  if (active) {
    shown.push(manager.getPreviewIdForParent(active))
  }
  for (const tabId of shown) {
    if (tabId) {
      visible.add(tabId)
    }
  }
  return visible
}

function candidatesOf(manager: Manager): TabCandidate[] {
  const visible = visibleTabIds(manager)
  const candidates: TabCandidate[] = []
  for (const { tabId, webContents } of manager.listRuntimes()) {
    const record = manager.getRecord(tabId)
    if (record) {
      candidates.push({
        tabId,
        profileId: record.profileId,
        url: record.url,
        loaded: webContents !== null,
        visible: visible.has(tabId)
      })
    }
  }
  return candidates
}

export function unloadBackgroundTabs(scope: ClearScope): VisibleTab[] {
  const visibleTabs: VisibleTab[] = []
  for (const manager of getTabManagers()) {
    runWithWindowContext(manager.windowId, () => {
      const { unload, reload } = affectedTabs(candidatesOf(manager), scope)
      for (const tabId of unload) {
        manager.unloadTab(tabId)
      }
      for (const tabId of reload) {
        visibleTabs.push({ manager, tabId })
      }
    })
  }
  return visibleTabs
}

export function reloadVisibleTabs(visibleTabs: VisibleTab[]): void {
  for (const { manager, tabId } of visibleTabs) {
    runWithWindowContext(manager.windowId, () => manager.reload(tabId, true))
  }
}
