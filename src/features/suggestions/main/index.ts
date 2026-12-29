import { app } from 'electron'
import { z } from 'zod'
import { isPrivateProfileId } from '@/shared/common/profiles'
import type { FeatureContext } from '@/shared/main/feature'
import { getSettings } from '@/features/shell/main'
import { getProfile } from '@/features/profiles/main'
import { normalizeQuery, originOf, queryKey } from './normalize'
import { extractSearchQuery } from './queryExtract'
import { rankSuggestions } from './matcher'
import { SuggestionsRepo } from './store'
import { MAX_SUGGESTIONS, type TabCandidateSnapshot } from '../shared/types'

const DEDUPE_WINDOW_MS = 5000
const PENDING_TYPED_TTL_MS = 10000

interface PendingTyped {
  tabId: string | undefined
  profileId: string | null
  host: string
  expiresAt: number
}

let repo: SuggestionsRepo | null = null
let tabCandidatesProvider: ((profileId: string) => TabCandidateSnapshot) | null = null

export function setTabCandidatesProvider(provider: (profileId: string) => TabCandidateSnapshot): void {
  tabCandidatesProvider = provider
}

export function faviconForUrl(profileId: string, rawUrl: string): string {
  if (!repo || isPrivateProfileId(profileId)) {
    return ''
  }
  const origin = originOf(rawUrl)
  if (!origin) {
    return ''
  }
  return repo.getProfile(profileId).faviconsByOrigin[origin] ?? ''
}
const pendingTyped: PendingTyped[] = []
const searchDedupe = new Map<string, number>()

function enabled(): boolean {
  return getSettings().suggestionsEnabled !== false
}

function hostFromUrl(raw: string): string {
  try {
    return new URL(raw).hostname.toLowerCase()
  } catch {
    return ''
  }
}

function dedupeKey(profileId: string, query: string): string {
  return `${profileId}:${queryKey(query)}`
}

function recordSubmittedQuery(profileId: string, rawQuery: string): void {
  const query = normalizeQuery(rawQuery)
  if (!query) {
    return
  }
  const now = Date.now()
  repo?.recordQuery(profileId, query, now)
  searchDedupe.set(dedupeKey(profileId, query), now + DEDUPE_WINDOW_MS)
}

function consumePendingTyped(tabId: string | undefined, profileId: string, url: string): boolean {
  const now = Date.now()
  for (let index = pendingTyped.length - 1; index >= 0; index -= 1) {
    if (pendingTyped[index].expiresAt < now) {
      pendingTyped.splice(index, 1)
    }
  }
  const host = hostFromUrl(url)
  const foundIndex = pendingTyped.findIndex((entry) => {
    if (entry.expiresAt < now) {
      return false
    }
    if (tabId && entry.tabId && entry.tabId === tabId) {
      return true
    }
    if (entry.profileId && entry.profileId !== profileId) {
      return false
    }
    if (!entry.host || !host) {
      return false
    }
    return host === entry.host || host === `www.${entry.host}` || `www.${host}` === entry.host
  })
  if (foundIndex === -1) {
    return false
  }
  pendingTyped.splice(foundIndex, 1)
  return true
}

export function registerSuggestions(ctx: FeatureContext): void {
  repo = new SuggestionsRepo(app.getPath('userData'))

  ctx.commands.register({
    id: 'suggestions.query',
    title: 'Query suggestions',
    category: 'Navigation',
    schema: z.object({
      query: z.string(),
      profileId: z.string(),
      limit: z.number().int().min(1).max(20).optional(),
      visitsOnly: z.boolean().optional()
    }),
    run: (args) => {
      if (!repo || !enabled() || isPrivateProfileId(args.profileId)) {
        return []
      }
      if (!getProfile(args.profileId)) {
        return []
      }
      const limit = args.limit ?? MAX_SUGGESTIONS
      const snapshot = tabCandidatesProvider ? tabCandidatesProvider(args.profileId) : undefined
      return rankSuggestions(repo.getProfile(args.profileId), args.query, Date.now(), limit, snapshot, args.visitsOnly === true)
    }
  })

  ctx.commands.register({
    id: 'suggestions.clear',
    title: 'Clear suggestions',
    category: 'Navigation',
    schema: z.object({ profileId: z.string().optional(), since: z.number().optional() }),
    run: (args) => {
      repo?.clear(args.profileId, args.since)
      return true
    }
  })

  ctx.commands.register({
    id: 'suggestions.forgetUrl',
    title: 'Forget URL from suggestions',
    category: 'Navigation',
    schema: z.object({ profileId: z.string(), url: z.string() }),
    run: (args) => {
      repo?.forgetUrl(args.profileId, args.url)
      return true
    }
  })
}

export function startSuggestions(ctx: FeatureContext): void {
  repo?.load()

  ctx.events.on('navigation.submitted', (payload) => {
    if (!enabled()) {
      return
    }
    const data = payload as {
      profileId?: string | null
      tabId?: string
      url?: string
      rawInput?: string
      inputKind?: string
      isPrivate?: boolean
    }
    if (data.isPrivate || isPrivateProfileId(data.profileId)) {
      return
    }
    const raw = data.rawInput?.trim()
    if (!raw) {
      return
    }
    if (data.inputKind === 'search') {
      if (data.profileId) {
        recordSubmittedQuery(data.profileId, raw)
      }
      return
    }
    const url = data.url ?? raw
    pendingTyped.push({
      tabId: data.tabId,
      profileId: data.profileId ?? null,
      host: hostFromUrl(url),
      expiresAt: Date.now() + PENDING_TYPED_TTL_MS
    })
  })

  ctx.events.on('tab.navigated', (payload) => {
    if (!enabled()) {
      return
    }
    const data = payload as {
      tabId: string
      profileId: string
      url: string
      title?: string
      isInPage?: boolean
      isRestore?: boolean
      isReload?: boolean
      isBackForward?: boolean
      isPrivate?: boolean
    }
    if (!data.profileId || !data.url) {
      return
    }
    if (data.isPrivate || isPrivateProfileId(data.profileId)) {
      return
    }
    if (data.isRestore || data.isReload || data.isBackForward) {
      return
    }
    const settings = getSettings()
    const extracted = extractSearchQuery(data.url, settings.searchEngine, settings.customSearchUrl)
    if (extracted) {
      const key = dedupeKey(data.profileId, extracted)
      const expires = searchDedupe.get(key)
      if (expires !== undefined) {
        searchDedupe.delete(key)
        if (expires >= Date.now()) {
          return
        }
      }
      repo?.recordQuery(data.profileId, extracted, Date.now())
      return
    }
    const typed = consumePendingTyped(data.tabId, data.profileId, data.url)
    repo?.recordVisit(data.profileId, data.url, data.title ?? '', { typed, now: Date.now() })
  })

  ctx.events.on('tab.metadata-updated', (payload) => {
    if (!enabled()) {
      return
    }
    const data = payload as {
      tabId: string
      profileId: string
      url: string
      title?: string
      favicon?: string
      isPrivate?: boolean
    }
    if (!data.profileId || !data.url) {
      return
    }
    if (data.isPrivate || isPrivateProfileId(data.profileId)) {
      return
    }
    repo?.updateMetadata(data.profileId, data.url, { title: data.title, favicon: data.favicon })
  })

  ctx.events.on('profile.deleted', (payload) => {
    const data = payload as { profileId?: string }
    if (data.profileId) {
      repo?.deleteProfile(data.profileId)
    }
  })
}

export function stopSuggestions(): void {
  repo?.flush()
  pendingTyped.length = 0
  searchDedupe.clear()
}
