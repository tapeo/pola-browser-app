import type { TabView, ViewState } from '@/shared/common/types'

export function sortedTabs(view: ViewState, filter: (tabId: string) => boolean): TabView[] {
  return Object.entries(view.placements)
    .filter(([tabId, placement]) => filter(tabId) && Boolean(view.tabs[tabId]) && placement)
    .sort((a, b) => {
      if (a[1].order !== b[1].order) {
        return a[1].order - b[1].order
      }
      return a[0].localeCompare(b[0])
    })
    .map(([tabId]) => view.tabs[tabId])
}

export function nextSiblingId(tabId: string, group: TabView[]): string | null {
  const index = group.findIndex((tab) => tab.record.id === tabId)
  if (index < 0 || index + 1 >= group.length) {
    return null
  }
  return group[index + 1].record.id
}
