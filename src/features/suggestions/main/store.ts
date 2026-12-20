import { z } from 'zod'
import { Store, type SliceHandle } from '@/shared/main/store'
import { cleanTitle, normalizeQuery, normalizeUrl, originOf, queryKey } from './normalize'
import type { ProfileSuggestions, QueryEntry, SuggestionsSlice, VisitEntry } from '../shared/types'

export const MAX_VISITS_PER_PROFILE = 1000
export const MAX_QUERIES_PER_PROFILE = 400
export const MAX_FAVICONS_PER_PROFILE = 300
export const MAX_FAVICON_LENGTH = 8192
const PRUNE_FACTOR = 1.1
const MS_PER_DAY = 86400000

const visitSchema = z.object({
  url: z.string(),
  title: z.string(),
  visitCount: z.number(),
  typedCount: z.number(),
  lastVisitAt: z.number()
})

const querySchema = z.object({
  query: z.string(),
  count: z.number(),
  lastUsedAt: z.number()
})

const profileSchema = z.object({
  visits: z.record(z.string(), visitSchema),
  queries: z.record(z.string(), querySchema),
  faviconsByOrigin: z.record(z.string(), z.string())
})

export const suggestionsSchema = z.object({
  byProfile: z.record(z.string(), profileSchema)
}) as z.ZodType<SuggestionsSlice>

export function createEmptyProfile(): ProfileSuggestions {
  return { visits: {}, queries: {}, faviconsByOrigin: {} }
}

function decay(lastAt: number, now: number): number {
  const ageDays = Math.max(0, now - lastAt) / MS_PER_DAY
  return 0.5 ** (ageDays / 14)
}

function visitScore(entry: VisitEntry, now: number): number {
  return (1 + Math.log1p(entry.visitCount) + entry.typedCount) * decay(entry.lastVisitAt, now)
}

function queryScore(entry: QueryEntry, now: number): number {
  return (1 + Math.log1p(entry.count)) * decay(entry.lastUsedAt, now)
}

function needsPrune(profile: ProfileSuggestions): boolean {
  if (Object.keys(profile.visits).length > MAX_VISITS_PER_PROFILE * PRUNE_FACTOR) {
    return true
  }
  if (Object.keys(profile.queries).length > MAX_QUERIES_PER_PROFILE * PRUNE_FACTOR) {
    return true
  }
  return Object.keys(profile.faviconsByOrigin).length > MAX_FAVICONS_PER_PROFILE * PRUNE_FACTOR
}

export function pruneProfile(profile: ProfileSuggestions, now: number): void {
  const visitKeys = Object.keys(profile.visits)
  if (visitKeys.length > MAX_VISITS_PER_PROFILE * PRUNE_FACTOR) {
    const ranked = visitKeys
      .map((key) => [key, profile.visits[key]] as const)
      .sort((a, b) => {
        const diff = visitScore(b[1], now) - visitScore(a[1], now)
        if (diff !== 0) {
          return diff
        }
        if (b[1].lastVisitAt !== a[1].lastVisitAt) {
          return b[1].lastVisitAt - a[1].lastVisitAt
        }
        return a[0].localeCompare(b[0])
      })
    const keep = new Set(ranked.slice(0, MAX_VISITS_PER_PROFILE).map(([key]) => key))
    for (const key of visitKeys) {
      if (!keep.has(key)) {
        delete profile.visits[key]
      }
    }
  }

  const latestByOrigin = new Map<string, number>()
  for (const visit of Object.values(profile.visits)) {
    const origin = originOf(visit.url)
    if (!origin) {
      continue
    }
    const previous = latestByOrigin.get(origin) ?? 0
    if (visit.lastVisitAt > previous) {
      latestByOrigin.set(origin, visit.lastVisitAt)
    }
  }
  for (const origin of Object.keys(profile.faviconsByOrigin)) {
    if (!latestByOrigin.has(origin)) {
      delete profile.faviconsByOrigin[origin]
    }
  }
  const faviconKeys = Object.keys(profile.faviconsByOrigin)
  if (faviconKeys.length > MAX_FAVICONS_PER_PROFILE) {
    const ranked = faviconKeys.sort(
      (a, b) => (latestByOrigin.get(b) ?? 0) - (latestByOrigin.get(a) ?? 0) || a.localeCompare(b)
    )
    const keep = new Set(ranked.slice(0, MAX_FAVICONS_PER_PROFILE))
    for (const key of faviconKeys) {
      if (!keep.has(key)) {
        delete profile.faviconsByOrigin[key]
      }
    }
  }

  const queryKeys = Object.keys(profile.queries)
  if (queryKeys.length > MAX_QUERIES_PER_PROFILE * PRUNE_FACTOR) {
    const ranked = queryKeys
      .map((key) => [key, profile.queries[key]] as const)
      .sort((a, b) => {
        const diff = queryScore(b[1], now) - queryScore(a[1], now)
        if (diff !== 0) {
          return diff
        }
        if (b[1].lastUsedAt !== a[1].lastUsedAt) {
          return b[1].lastUsedAt - a[1].lastUsedAt
        }
        return a[0].localeCompare(b[0])
      })
    const keep = new Set(ranked.slice(0, MAX_QUERIES_PER_PROFILE).map(([key]) => key))
    for (const key of queryKeys) {
      if (!keep.has(key)) {
        delete profile.queries[key]
      }
    }
  }
}

export interface RecordVisitOptions {
  typed?: boolean
  favicon?: string
  now?: number
}

export class SuggestionsRepo {
  private store: Store
  private handle: SliceHandle<SuggestionsSlice>

  constructor(dir: string, options?: { fileName?: string; saveDelayMs?: number }) {
    this.store = new Store({
      dir,
      fileName: options?.fileName ?? 'suggestions.json',
      saveDelayMs: options?.saveDelayMs ?? 2000
    })
    this.handle = this.store.register<SuggestionsSlice>('suggestions', {
      version: 1,
      schema: suggestionsSchema,
      createDefault: () => ({ byProfile: {} })
    })
  }

  load(): void {
    this.store.load()
  }

  flush(): void {
    this.store.flush()
  }

  getProfile(profileId: string): ProfileSuggestions {
    return this.handle.get().byProfile[profileId] ?? createEmptyProfile()
  }

  recordVisit(profileId: string, rawUrl: string, rawTitle: string, options?: RecordVisitOptions): void {
    const url = normalizeUrl(rawUrl)
    if (!url) {
      return
    }
    const now = options?.now ?? Date.now()
    const title = cleanTitle(rawTitle)
    const typed = options?.typed === true
    const favicon = options?.favicon ?? ''
    this.handle.update((draft) => {
      let profile = draft.byProfile[profileId]
      if (!profile) {
        profile = createEmptyProfile()
        draft.byProfile[profileId] = profile
      }
      const existing = profile.visits[url]
      if (existing) {
        existing.visitCount += 1
        if (typed) {
          existing.typedCount += 1
        }
        existing.lastVisitAt = now
        if (title) {
          existing.title = title
        }
      } else {
        profile.visits[url] = {
          url,
          title,
          visitCount: 1,
          typedCount: typed ? 1 : 0,
          lastVisitAt: now
        }
      }
      if (favicon && favicon.length <= MAX_FAVICON_LENGTH && favicon.startsWith('data:image/')) {
        const origin = originOf(url)
        if (origin) {
          profile.faviconsByOrigin[origin] = favicon
        }
      }
      if (needsPrune(profile)) {
        pruneProfile(profile, now)
      }
    })
  }

  recordQuery(profileId: string, rawQuery: string, now = Date.now()): void {
    const query = normalizeQuery(rawQuery)
    if (!query) {
      return
    }
    const key = queryKey(query)
    this.handle.update((draft) => {
      let profile = draft.byProfile[profileId]
      if (!profile) {
        profile = createEmptyProfile()
        draft.byProfile[profileId] = profile
      }
      const existing = profile.queries[key]
      if (existing) {
        existing.count += 1
        existing.query = query
        existing.lastUsedAt = now
      } else {
        profile.queries[key] = { query, count: 1, lastUsedAt: now }
      }
      if (needsPrune(profile)) {
        pruneProfile(profile, now)
      }
    })
  }

  updateMetadata(profileId: string, rawUrl: string, patch: { title?: string; favicon?: string }): void {
    const url = normalizeUrl(rawUrl)
    if (!url) {
      return
    }
    const now = Date.now()
    const current = this.handle.get().byProfile[profileId]
    if (!current) {
      return
    }
    const currentVisit = current.visits[url]
    if (!currentVisit) {
      return
    }
    const titlePatch = patch.title !== undefined ? cleanTitle(patch.title) : ''
    const titleChanged = titlePatch !== '' && titlePatch !== currentVisit.title
    const faviconValid = Boolean(
      patch.favicon &&
        patch.favicon.length <= MAX_FAVICON_LENGTH &&
        patch.favicon.startsWith('data:image/')
    )
    const faviconOrigin = faviconValid ? originOf(url) : ''
    const faviconChanged = Boolean(
      faviconValid && faviconOrigin && current.faviconsByOrigin[faviconOrigin] !== patch.favicon
    )
    const prune = needsPrune(current)
    if (!titleChanged && !faviconChanged && !prune) {
      return
    }
    this.handle.update((draft) => {
      const profile = draft.byProfile[profileId]
      if (!profile) {
        return
      }
      const visit = profile.visits[url]
      if (!visit) {
        return
      }
      if (titleChanged) {
        visit.title = titlePatch
      }
      if (faviconChanged && patch.favicon && faviconOrigin) {
        profile.faviconsByOrigin[faviconOrigin] = patch.favicon
      }
      if (prune) {
        pruneProfile(profile, now)
      }
    })
  }

  clear(profileId?: string, since?: number): void {
    this.handle.update((draft) => {
      if (since === undefined) {
        if (profileId) {
          delete draft.byProfile[profileId]
          return
        }
        draft.byProfile = {}
        return
      }
      for (const [id, profile] of Object.entries(draft.byProfile)) {
        if (profileId && id !== profileId) {
          continue
        }
        for (const [key, visit] of Object.entries(profile.visits)) {
          if (visit.lastVisitAt >= since) {
            delete profile.visits[key]
          }
        }
        for (const [key, query] of Object.entries(profile.queries)) {
          if (query.lastUsedAt >= since) {
            delete profile.queries[key]
          }
        }
        pruneProfile(profile, Date.now())
        if (
          Object.keys(profile.visits).length === 0 &&
          Object.keys(profile.queries).length === 0 &&
          Object.keys(profile.faviconsByOrigin).length === 0
        ) {
          delete draft.byProfile[id]
        }
      }
    })
  }

  forgetUrl(profileId: string, rawUrl: string): void {
    const url = normalizeUrl(rawUrl)
    if (!url) {
      return
    }
    const current = this.handle.get().byProfile[profileId]
    if (!current || !current.visits[url]) {
      return
    }
    this.handle.update((draft) => {
      const profile = draft.byProfile[profileId]
      if (!profile) {
        return
      }
      delete profile.visits[url]
      pruneProfile(profile, Date.now())
    })
  }

  deleteProfile(profileId: string): void {
    this.clear(profileId)
  }
}
