import type { TabKind } from '@/shared/common/types'

export const MAX_SUGGESTIONS = 6

export interface VisitSuggestion {
  id: string
  kind: 'visit'
  url: string
  displayUrl: string
  title: string
  favicon: string
}

export interface QuerySuggestion {
  id: string
  kind: 'query'
  query: string
}

export interface TabSuggestion {
  id: string
  kind: 'tab'
  tabId: string
  url: string
  displayUrl: string
  title: string
  favicon: string
  tabKind: TabKind
  spaceId: string | null
  spaceName: string
  spaceEmoji: string
  inActiveSpace: boolean
  loaded: boolean
}

export type SuggestionItem = TabSuggestion | VisitSuggestion | QuerySuggestion

export interface TabCandidate {
  tabId: string
  profileId: string
  url: string
  title: string
  favicon: string
  pinnedFavicon: string
  pinnedUrl: string
  tabKind: TabKind
  spaceId: string | null
  spaceName: string
  spaceEmoji: string
  lastActiveAt: number
  loaded: boolean
}

export interface TabCandidateSnapshot {
  activeSpaceId: string
  activeTabId: string | null
  tabs: TabCandidate[]
}

export interface VisitEntry {
  url: string
  title: string
  visitCount: number
  typedCount: number
  lastVisitAt: number
}

export interface QueryEntry {
  query: string
  count: number
  lastUsedAt: number
}

export interface ProfileSuggestions {
  visits: Record<string, VisitEntry>
  queries: Record<string, QueryEntry>
  faviconsByOrigin: Record<string, string>
}

export interface SuggestionsSlice {
  byProfile: Record<string, ProfileSuggestions>
}

export type InputKind = 'url' | 'search' | 'suggestion'
