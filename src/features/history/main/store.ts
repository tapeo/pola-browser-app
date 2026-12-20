import { z } from 'zod'
import { newId } from '@/shared/common/ids'
import { Store, type SliceHandle } from '@/shared/main/store'
import {
  DEDUPE_WINDOW_MS,
  MAX_ENTRIES_PER_PROFILE,
  MAX_FAVICON_LENGTH,
  MAX_PAGE,
  MAX_TITLE_LENGTH,
  PAGE_SIZE,
  RETENTION_DAYS,
  type HistoryEntry,
  type HistoryQueryArgs,
  type HistoryQueryResult,
  type HistoryRow,
  type HistorySlice,
  type ProfileHistory
} from '../shared/types'

const MS_PER_DAY = 86400000

const entrySchema = z.object({
  id: z.string(),
  url: z.string(),
  title: z.string(),
  visitedAt: z.number()
})

const profileSchema = z.object({
  entries: z.array(entrySchema),
  faviconsByOrigin: z.record(z.string(), z.string())
})

export const historySchema = z.object({
  byProfile: z.record(z.string(), profileSchema)
}) as z.ZodType<HistorySlice>

function originOf(url: string): string {
  try {
    return new URL(url).origin.toLowerCase()
  } catch {
    return ''
  }
}

function cleanTitle(value: string): string {
  return value.trim().replace(/\s+/g, ' ').slice(0, MAX_TITLE_LENGTH)
}

function needsPrune(profile: ProfileHistory, now: number): boolean {
  if (profile.entries.length > MAX_ENTRIES_PER_PROFILE) {
    return true
  }
  const cutoff = now - RETENTION_DAYS * MS_PER_DAY
  for (const entry of profile.entries) {
    if (entry.visitedAt < cutoff) {
      return true
    }
  }
  return false
}

function entriesSorted(entries: HistoryEntry[]): boolean {
  for (let index = 1; index < entries.length; index += 1) {
    if (entries[index - 1].visitedAt > entries[index].visitedAt) {
      return false
    }
  }
  return true
}

export function pruneProfile(profile: ProfileHistory, now: number): void {
  const cutoff = now - RETENTION_DAYS * MS_PER_DAY
  let needsCut = false
  for (const entry of profile.entries) {
    if (entry.visitedAt < cutoff) {
      needsCut = true
      break
    }
  }
  if (needsCut) {
    profile.entries = profile.entries.filter((entry) => entry.visitedAt >= cutoff)
  }
  if (profile.entries.length > MAX_ENTRIES_PER_PROFILE) {
    profile.entries = profile.entries.slice(-MAX_ENTRIES_PER_PROFILE)
  }
  if (Object.keys(profile.faviconsByOrigin).length === 0) {
    return
  }
  const usedOrigins = new Set<string>()
  for (const entry of profile.entries) {
    const origin = originOf(entry.url)
    if (origin) {
      usedOrigins.add(origin)
    }
  }
  for (const origin of Object.keys(profile.faviconsByOrigin)) {
    if (!usedOrigins.has(origin)) {
      delete profile.faviconsByOrigin[origin]
    }
  }
}

export class HistoryRepo {
  private store: Store
  private handle: SliceHandle<HistorySlice>

  constructor(dir: string, options?: { fileName?: string; saveDelayMs?: number }) {
    this.store = new Store({
      dir,
      fileName: options?.fileName ?? 'history.json',
      saveDelayMs: options?.saveDelayMs ?? 5000
    })
    this.handle = this.store.register<HistorySlice>('history', {
      version: 1,
      schema: historySchema,
      createDefault: () => ({ byProfile: {} })
    })
  }

  load(now: number): void {
    this.store.load()
    this.pruneAll(now)
  }

  flush(): void {
    this.store.flush()
  }

  get(): HistorySlice {
    return this.handle.get()
  }

  record(profileId: string, url: string, rawTitle: string, now = Date.now()): string {
    const title = cleanTitle(rawTitle)
    let entryId = ''
    this.handle.update((draft) => {
      let profile = draft.byProfile[profileId]
      if (!profile) {
        profile = { entries: [], faviconsByOrigin: {} }
        draft.byProfile[profileId] = profile
      }
      const last = profile.entries[profile.entries.length - 1]
      if (last && last.url === url && now >= last.visitedAt && now - last.visitedAt < DEDUPE_WINDOW_MS) {
        last.visitedAt = now
        if (title) {
          last.title = title
        }
        entryId = last.id
      } else {
        const entry: HistoryEntry = {
          id: newId('hist'),
          url,
          title,
          visitedAt: now
        }
        profile.entries.push(entry)
        entryId = entry.id
      }
      if (needsPrune(profile, now)) {
        pruneProfile(profile, now)
      }
    })
    return entryId
  }

  updateMetadata(profileId: string, entryId: string, patch: { title?: string; favicon?: string }): void {
    const now = Date.now()
    const current = this.handle.get().byProfile[profileId]
    if (!current) {
      return
    }
    const currentEntry = current.entries.find((candidate) => candidate.id === entryId)
    if (!currentEntry) {
      return
    }
    const titlePatch = patch.title !== undefined ? cleanTitle(patch.title) : ''
    const titleChanged = titlePatch !== '' && titlePatch !== currentEntry.title
    const faviconValid = Boolean(
      patch.favicon &&
        patch.favicon.length <= MAX_FAVICON_LENGTH &&
        patch.favicon.startsWith('data:image/')
    )
    const faviconOrigin = faviconValid ? originOf(currentEntry.url) : ''
    const faviconChanged = Boolean(
      faviconValid && faviconOrigin && current.faviconsByOrigin[faviconOrigin] !== patch.favicon
    )
    const prune = needsPrune(current, now)
    if (!titleChanged && !faviconChanged && !prune) {
      return
    }
    this.handle.update((draft) => {
      const profile = draft.byProfile[profileId]
      if (!profile) {
        return
      }
      const entry = profile.entries.find((candidate) => candidate.id === entryId)
      if (!entry) {
        return
      }
      if (titleChanged) {
        entry.title = titlePatch
      }
      if (faviconChanged && patch.favicon && faviconOrigin) {
        profile.faviconsByOrigin[faviconOrigin] = patch.favicon
      }
      if (prune) {
        pruneProfile(profile, now)
      }
    })
  }

  query(args: HistoryQueryArgs, _now = Date.now()): HistoryQueryResult {
    const needle = (args.search ?? '').trim().toLowerCase()
    const limit = Math.max(1, Math.min(MAX_PAGE, Math.floor(args.limit ?? PAGE_SIZE)))
    const slice = this.handle.get()
    const entries: [string, ProfileHistory][] = []
    if (args.profileId !== undefined) {
      const profile = slice.byProfile[args.profileId]
      if (profile) {
        entries.push([args.profileId, profile])
      }
    } else {
      entries.push(...Object.entries(slice.byProfile))
    }
    const rows: HistoryRow[] = []
    for (const [profileId, profile] of entries) {
      for (const entry of profile.entries) {
        if (args.before !== undefined && entry.visitedAt >= args.before) {
          continue
        }
        if (
          needle &&
          !entry.title.toLowerCase().includes(needle) &&
          !entry.url.toLowerCase().includes(needle)
        ) {
          continue
        }
        rows.push({
          ...entry,
          profileId,
          favicon: profile.faviconsByOrigin[originOf(entry.url)] ?? ''
        })
      }
    }
    rows.sort((a, b) => b.visitedAt - a.visitedAt || b.id.localeCompare(a.id))
    const hasMore = rows.length > limit
    const page = rows.slice(0, limit)
    const nextBefore = hasMore && page.length > 0 ? page[page.length - 1].visitedAt : null
    return { rows: page, nextBefore }
  }

  delete(ids: string[]): { profileId: string; url: string }[] {
    const wanted = new Set(ids)
    const removed: { profileId: string; url: string }[] = []
    this.handle.update((draft) => {
      for (const [profileId, profile] of Object.entries(draft.byProfile)) {
        const kept: HistoryEntry[] = []
        for (const entry of profile.entries) {
          if (wanted.has(entry.id)) {
            removed.push({ profileId, url: entry.url })
          } else {
            kept.push(entry)
          }
        }
        if (kept.length !== profile.entries.length) {
          profile.entries = kept
          pruneProfile(profile, Date.now())
        }
        if (profile.entries.length === 0) {
          delete draft.byProfile[profileId]
        }
      }
    })
    const seen = new Set<string>()
    return removed.filter((item) => {
      const key = `${item.profileId}\u0000${item.url}`
      if (seen.has(key)) {
        return false
      }
      seen.add(key)
      return true
    })
  }

  clear(profileId: string | undefined, since: number | undefined): void {
    this.handle.update((draft) => {
      if (since === undefined) {
        if (profileId) {
          delete draft.byProfile[profileId]
        } else {
          draft.byProfile = {}
        }
        return
      }
      for (const [id, profile] of Object.entries(draft.byProfile)) {
        if (profileId && id !== profileId) {
          continue
        }
        profile.entries = profile.entries.filter((entry) => entry.visitedAt < since)
        pruneProfile(profile, Date.now())
        if (profile.entries.length === 0) {
          delete draft.byProfile[id]
        }
      }
    })
  }

  hasUrl(profileId: string, url: string): boolean {
    const profile = this.handle.get().byProfile[profileId]
    if (!profile) {
      return false
    }
    return profile.entries.some((entry) => entry.url === url)
  }

  deleteProfile(profileId: string): void {
    this.clear(profileId, undefined)
  }

  private pruneAll(now: number): void {
    const profiles = this.handle.get().byProfile
    let needs = false
    for (const profile of Object.values(profiles)) {
      if (profile.entries.length === 0 || needsPrune(profile, now) || !entriesSorted(profile.entries)) {
        needs = true
        break
      }
    }
    if (!needs) {
      return
    }
    this.handle.update((draft) => {
      for (const [profileId, profile] of Object.entries(draft.byProfile)) {
        profile.entries.sort((a, b) => a.visitedAt - b.visitedAt)
        pruneProfile(profile, now)
        if (profile.entries.length === 0) {
          delete draft.byProfile[profileId]
        }
      }
    })
  }
}
