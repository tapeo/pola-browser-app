import { isPrivateProfileId } from '@/shared/common/profiles'
import { displayUrl } from '@/shared/common/url'
import { MAX_SUGGESTIONS, type TabSuggestion } from '@/features/suggestions/shared/types'
import type { Placement, Space, TabView } from '@/shared/common/types'

export interface OpenTabsView {
  spaces: Space[]
  tabs: Record<string, TabView>
  placements: Record<string, Placement>
  activeSpaceId: string
  activeTabId: string | null
  suggestionsEnabled: boolean
}

interface Entry {
  tabId: string
  lastActiveAt: number
  order: number
  item: TabSuggestion
}

export function openTabSuggestions(view: OpenTabsView): TabSuggestion[] {
  if (!view.suggestionsEnabled) {
    return []
  }
  const spacesById = new Map(view.spaces.map((space) => [space.id, space]))
  const entries: Entry[] = []
  for (const [tabId, tab] of Object.entries(view.tabs)) {
    const placement = view.placements[tabId]
    if (tabId === view.activeTabId || !placement) {
      continue
    }
    const record = tab.record
    if (isPrivateProfileId(record.profileId)) {
      continue
    }
    let essential = false
    if (placement.kind === 'essential') {
      essential = true
    }
    const space = essential ? undefined : spacesById.get(placement.spaceId ?? '')
    let spaceId = placement.spaceId
    if (essential) {
      spaceId = null
    }
    let spaceName = ''
    let spaceEmoji = ''
    if (space) {
      spaceName = space.name
      spaceEmoji = space.emoji
    }
    let inActiveSpace = essential
    if (!essential && placement.spaceId === view.activeSpaceId) {
      inActiveSpace = true
    }
    let favicon = record.favicon
    if (!favicon) {
      favicon = record.pinnedFavicon
    }
    const title = record.title.trim()
    entries.push({
      tabId,
      lastActiveAt: record.lastActiveAt,
      order: placement.order,
      item: {
        id: `tab:${tabId}`,
        kind: 'tab',
        tabId,
        url: record.url,
        displayUrl: displayUrl(record.url),
        title,
        favicon,
        tabKind: placement.kind,
        spaceId,
        spaceName,
        spaceEmoji,
        inActiveSpace,
        loaded: tab.runtime.loaded
      }
    })
  }
  entries.sort((a, b) => {
    const aUsed = a.lastActiveAt > 0
    const bUsed = b.lastActiveAt > 0
    if (aUsed !== bUsed) {
      if (aUsed) {
        return -1
      }
      return 1
    }
    if (a.lastActiveAt !== b.lastActiveAt) {
      return b.lastActiveAt - a.lastActiveAt
    }
    if (a.order !== b.order) {
      return a.order - b.order
    }
    return a.tabId.localeCompare(b.tabId)
  })
  return entries.slice(0, MAX_SUGGESTIONS).map((entry) => entry.item)
}
