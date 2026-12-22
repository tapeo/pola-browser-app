import { z } from 'zod'
import { isPrivateProfileId } from '@/shared/common/profiles'
import type { TabHistory, TabRecord } from '@/shared/common/types'

const historyEntrySchema = z.object({
  url: z.string(),
  title: z.string(),
  pageState: z.string().optional()
})

export const tabRecordSchema = z.object({
  id: z.string(),
  profileId: z.string(),
  returnProfileId: z.string().optional(),
  previewOf: z.string().optional(),
  url: z.string(),
  title: z.string(),
  favicon: z.string(),
  pinnedUrl: z.string(),
  pinnedFavicon: z.string().default(''),
  history: z
    .object({
      entries: z.array(historyEntrySchema),
      index: z.number()
    })
    .nullable(),
  lastActiveAt: z.number()
})

export const tabsSchema = z.object({
  tabs: z.record(z.string(), tabRecordSchema)
})

export interface TabsSlice {
  tabs: Record<string, TabRecord>
}

export function createTabRecord(id: string, profileId: string, url: string): TabRecord {
  return {
    id,
    profileId,
    url,
    title: '',
    favicon: '',
    pinnedUrl: '',
    pinnedFavicon: '',
    history: null,
    lastActiveAt: Date.now()
  }
}

export function projectTabsForPersistence(slice: TabsSlice): TabsSlice {
  const tabs: Record<string, TabRecord> = {}
  for (const [tabId, record] of Object.entries(slice.tabs)) {
    if (isPrivateProfileId(record.profileId) || record.previewOf) {
      continue
    }
    tabs[tabId] = record
  }
  return { tabs }
}

export function trimHistory(history: TabHistory, maxEntries: number): TabHistory {
  if (history.entries.length <= maxEntries) {
    return history
  }
  const half = Math.floor(maxEntries / 2)
  let start = history.index - half
  if (start < 0) {
    start = 0
  }
  const end = Math.min(history.entries.length, start + maxEntries)
  start = Math.max(0, end - maxEntries)
  return {
    entries: history.entries.slice(start, end),
    index: Math.min(Math.max(0, history.index - start), end - start - 1)
  }
}
