export const RETENTION_DAYS = 90
export const MAX_ENTRIES_PER_PROFILE = 5000
export const DEDUPE_WINDOW_MS = 5 * 60_000
export const PAGE_SIZE = 100
export const MAX_PAGE = 500
export const MAX_URL_LENGTH = 4096
export const MAX_TITLE_LENGTH = 300
export const MAX_FAVICON_LENGTH = 8192

export interface HistoryEntry {
  id: string
  url: string
  title: string
  visitedAt: number
}

export interface HistoryRow extends HistoryEntry {
  profileId: string
  favicon: string
}

export interface HistoryQueryArgs {
  profileId?: string
  search?: string
  before?: number
  limit?: number
}

export interface HistoryQueryResult {
  rows: HistoryRow[]
  nextBefore: number | null
}

export type HistoryClearRange = 'hour' | 'today' | 'all'

export interface ProfileHistory {
  entries: HistoryEntry[]
  faviconsByOrigin: Record<string, string>
}

export interface HistorySlice {
  byProfile: Record<string, ProfileHistory>
}

export function isRecordableUrl(url: string): boolean {
  if (!url || url.length > MAX_URL_LENGTH) {
    return false
  }
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return false
  }
  return parsed.protocol === 'http:' || parsed.protocol === 'https:'
}
