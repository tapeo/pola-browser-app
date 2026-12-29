import { displayUrl, hasAllowedScheme, looksLikeHost } from '@/shared/common/url'
import { normalizeText, normalizeUrl } from './normalize'
import {
  MAX_SUGGESTIONS,
  type ProfileSuggestions,
  type SuggestionItem,
  type TabCandidate,
  type TabCandidateSnapshot,
  type TabSuggestion
} from '../shared/types'

const DECAY_HALF_LIFE_DAYS = 14
const MS_PER_DAY = 86400000

interface Scored {
  item: SuggestionItem
  score: number
  lastAt: number
  sortKey: string
  rank: number
}

function decay(lastAt: number, now: number): number {
  const ageDays = Math.max(0, now - lastAt) / MS_PER_DAY
  return 0.5 ** (ageDays / DECAY_HALF_LIFE_DAYS)
}

function boundaryMatch(text: string, token: string): boolean {
  if (!text || !token) {
    return false
  }
  let index = text.indexOf(token)
  while (index !== -1) {
    if (index === 0) {
      return true
    }
    const previous = text[index - 1]
    if (' /-_.:?&='.includes(previous)) {
      return true
    }
    index = text.indexOf(token, index + 1)
  }
  return false
}

function tokenBoost(
  token: string,
  host: string,
  path: string,
  title: string,
  displayNoScheme: string,
  queryText: string
): number {
  let boost = 0.8
  if (host && host.startsWith(token)) {
    boost = Math.max(boost, 4)
  }
  if (displayNoScheme && displayNoScheme.startsWith(token)) {
    boost = Math.max(boost, 3)
  }
  if (title && title.startsWith(token)) {
    boost = Math.max(boost, 2.5)
  }
  if (queryText && queryText.startsWith(token)) {
    boost = Math.max(boost, 2.5)
  }
  if (
    boundaryMatch(host, token) ||
    boundaryMatch(title, token) ||
    boundaryMatch(path, token) ||
    boundaryMatch(queryText, token)
  ) {
    boost = Math.max(boost, 1.5)
  }
  return boost
}

function compareScored(a: Scored, b: Scored): number {
  if (b.score !== a.score) {
    return b.score - a.score
  }
  if (b.rank !== a.rank) {
    return b.rank - a.rank
  }
  if (b.lastAt !== a.lastAt) {
    return b.lastAt - a.lastAt
  }
  return a.sortKey.localeCompare(b.sortKey)
}

interface MatchFields {
  hostFull: string
  host: string
  path: string
  displayNoScheme: string
}

interface CachedMatch {
  parsed: URL
  fields: MatchFields
  display: string
}

const matchCache = new WeakMap<object, CachedMatch>()

function fieldsFor(parsed: URL): MatchFields {
  const hostFull = normalizeText(parsed.hostname)
  const host = hostFull.replace(/^www\./, '')
  let path = ''
  try {
    path = normalizeText(decodeURIComponent(`${parsed.pathname}${parsed.search}`))
  } catch {
    path = normalizeText(`${parsed.pathname}${parsed.search}`)
  }
  const shown = displayUrl(parsed.toString())
  const displayNoScheme = normalizeText(shown).replace(/^https?:\/\//, '')
  return { hostFull, host, path, displayNoScheme }
}

function fieldsMatch(fields: MatchFields, title: string, tokens: string[]): { matched: boolean; boost: number } {
  for (const token of tokens) {
    if (
      !fields.hostFull.includes(token) &&
      !fields.path.includes(token) &&
      !title.includes(token) &&
      !fields.displayNoScheme.includes(token)
    ) {
      return { matched: false, boost: 0 }
    }
  }
  let boost = 0
  for (const token of tokens) {
    boost = Math.max(boost, tokenBoost(token, fields.host, fields.path, title, fields.displayNoScheme, ''))
  }
  return { matched: true, boost }
}

function sanitizeTabUrl(raw: string): { url: string; parsed: URL } | null {
  if (!raw || raw.length > 2048) {
    return null
  }
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    return null
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null
  }
  const normalized = normalizeUrl(raw)
  if (normalized) {
    try {
      return { url: normalized, parsed: new URL(normalized) }
    } catch {
      return null
    }
  }
  const safe = `${parsed.origin}${parsed.pathname}`
  try {
    return { url: safe, parsed: new URL(safe) }
  } catch {
    return null
  }
}

function tabKindRank(candidate: TabCandidate): number {
  if (candidate.tabKind === 'essential') {
    return 3
  }
  if (candidate.tabKind === 'pinned') {
    return 2
  }
  return 1
}

function kindWeight(candidate: TabCandidate): number {
  if (candidate.tabKind === 'essential') {
    return 2.8
  }
  if (candidate.tabKind === 'pinned') {
    return 2.4
  }
  return 2
}

function tabCandidateBetter(a: TabCandidate, b: TabCandidate): boolean {
  const rankDiff = tabKindRank(a) - tabKindRank(b)
  if (rankDiff !== 0) {
    return rankDiff > 0
  }
  if (a.loaded !== b.loaded) {
    return a.loaded
  }
  if (a.lastActiveAt !== b.lastActiveAt) {
    return a.lastActiveAt > b.lastActiveAt
  }
  return a.tabId.localeCompare(b.tabId) < 0
}

export function rankSuggestions(
  data: ProfileSuggestions,
  rawQuery: string,
  now: number,
  limit = MAX_SUGGESTIONS,
  snapshot?: TabCandidateSnapshot,
  visitsOnly = false
): SuggestionItem[] {
  const trimmed = rawQuery.trim()
  if (!trimmed) {
    return []
  }
  const normalizedQuery = normalizeText(trimmed)
  const tokens = normalizedQuery.split(/\s+/).filter((token) => token.length > 0)
  if (tokens.length === 0) {
    return []
  }

  const rawVisits: Scored[] = []
  for (const entry of Object.values(data.visits)) {
    let cached = matchCache.get(entry)
    if (!cached) {
      try {
        const parsedUrl = new URL(entry.url)
        cached = { parsed: parsedUrl, fields: fieldsFor(parsedUrl), display: displayUrl(entry.url) }
        matchCache.set(entry, cached)
      } catch {
        continue
      }
    }
    const parsed = cached.parsed
    const fields = cached.fields
    const title = normalizeText(entry.title)
    const result = fieldsMatch(fields, title, tokens)
    if (!result.matched) {
      continue
    }
    const hitsRoot = parsed.pathname === '/' && !parsed.search && parsed.hash === ''
    const rootBonus = hitsRoot && tokens.length === 1 && !tokens[0].includes('/') ? 1.15 : 1
    const frequency = 1 + Math.log1p(entry.visitCount) + entry.typedCount * 1.5
    const score = result.boost * rootBonus * frequency * decay(entry.lastVisitAt, now)
    rawVisits.push({
      item: {
        id: `visit:${entry.url}`,
        kind: 'visit',
        url: entry.url,
        displayUrl: cached.display,
        title: entry.title,
        favicon: data.faviconsByOrigin[parsed.origin] ?? ''
      },
      score,
      lastAt: entry.lastVisitAt,
      rank: 0,
      sortKey: entry.url
    })
  }

  if (visitsOnly) {
    rawVisits.sort(compareScored)
    return rawVisits.slice(0, limit).map((entry) => entry.item)
  }

  const rawQueries: Scored[] = []
  for (const entry of Object.values(data.queries)) {
    const text = normalizeText(entry.query)
    if (text === normalizedQuery) {
      continue
    }
    let matched = true
    for (const token of tokens) {
      if (!text.includes(token)) {
        matched = false
        break
      }
    }
    if (!matched) {
      continue
    }
    let boost = 0
    for (const token of tokens) {
      boost = Math.max(boost, tokenBoost(token, '', '', text, '', text))
    }
    const score = boost * (1 + Math.log1p(entry.count)) * decay(entry.lastUsedAt, now)
    rawQueries.push({
      item: {
        id: `query:${text}`,
        kind: 'query',
        query: entry.query
      },
      score,
      lastAt: entry.lastUsedAt,
      rank: -1,
      sortKey: text
    })
  }

  const keptTabs = new Map<string, { candidate: TabCandidate; scored: Scored }>()
  if (snapshot) {
    for (const candidate of snapshot.tabs) {
      if (candidate.tabId === snapshot.activeTabId) {
        continue
      }
      const current = sanitizeTabUrl(candidate.url)
      if (!current) {
        continue
      }
      const visitData = data.visits[current.url]
      const title = candidate.title.trim() || visitData?.title || ''
      const titleNorm = normalizeText(title)
      let matched = false
      let boost = 0
      const currentMatch = fieldsMatch(fieldsFor(current.parsed), titleNorm, tokens)
      if (currentMatch.matched) {
        matched = true
        boost = currentMatch.boost
      }
      if (candidate.pinnedUrl && candidate.pinnedUrl !== candidate.url) {
        const pinned = sanitizeTabUrl(candidate.pinnedUrl)
        if (pinned) {
          const pinnedMatch = fieldsMatch(fieldsFor(pinned.parsed), titleNorm, tokens)
          if (pinnedMatch.matched) {
            matched = true
            boost = Math.max(boost, pinnedMatch.boost)
          }
        }
      }
      if (!matched) {
        continue
      }
      const inActiveSpace = candidate.tabKind === 'essential' || candidate.spaceId === snapshot.activeSpaceId
      const hitsRoot = current.parsed.pathname === '/' && !current.parsed.search && current.parsed.hash === ''
      const rootBonus = hitsRoot && tokens.length === 1 && !tokens[0].includes('/') ? 1.15 : 1
      const floor = candidate.tabKind === 'regular' ? 0.15 : 0.4
      const tabDecay = Math.max(floor, decay(candidate.lastActiveAt, now))
      const spaceMultiplier = inActiveSpace ? 1.2 : 1
      const loadedMultiplier = candidate.loaded ? 1.1 : 1
      const score = boost * rootBonus * kindWeight(candidate) * spaceMultiplier * loadedMultiplier * tabDecay
      const favicon =
        candidate.favicon || candidate.pinnedFavicon || data.faviconsByOrigin[current.parsed.origin] || ''
      let spaceId: string | null = candidate.spaceId
      let spaceName = candidate.spaceName
      let spaceEmoji = candidate.spaceEmoji
      if (candidate.tabKind === 'essential') {
        spaceId = null
        spaceName = ''
        spaceEmoji = ''
      }
      const item: TabSuggestion = {
        id: `tab:${candidate.tabId}`,
        kind: 'tab',
        tabId: candidate.tabId,
        url: current.url,
        displayUrl: displayUrl(current.url),
        title,
        favicon,
        tabKind: candidate.tabKind,
        spaceId,
        spaceName,
        spaceEmoji,
        inActiveSpace,
        loaded: candidate.loaded
      }
      const scored: Scored = {
        item,
        score,
        lastAt: candidate.lastActiveAt,
        sortKey: candidate.tabId,
        rank: tabKindRank(candidate)
      }
      const spaceKey = candidate.tabKind === 'essential' ? 'essential' : candidate.spaceId ?? ''
      const key = `${current.url}::${spaceKey}`
      const existing = keptTabs.get(key)
      if (!existing || tabCandidateBetter(candidate, existing.candidate)) {
        keptTabs.set(key, { candidate, scored })
      }
    }
  }
  const allTabs = [...keptTabs.values()]
  const visitsByUrl = new Map<string, Scored>()
  for (const visit of rawVisits) {
    if (visit.item.kind === 'visit') {
      visitsByUrl.set(visit.item.url, visit)
    }
  }
  for (const tab of allTabs) {
    const item = tab.scored.item
    if (item.kind !== 'tab') {
      continue
    }
    const visit = visitsByUrl.get(item.url)
    if (visit) {
      tab.scored.score = Math.max(tab.scored.score, visit.score * 1.15)
    }
  }
  allTabs.sort((a, b) => compareScored(a.scored, b.scored))
  rawVisits.sort(compareScored)
  rawQueries.sort(compareScored)

  const urlLike = hasAllowedScheme(trimmed) || looksLikeHost(trimmed)
  const selectSuggestions = (suppressedUrls: Set<string>, capacity: number): Scored[] => {
    if (capacity <= 0) {
      return []
    }
    const visits = rawVisits.filter(
      (visit) => visit.item.kind !== 'visit' || !suppressedUrls.has(visit.item.url)
    )
    let chosen: Scored[] = []
    if (urlLike) {
      chosen = visits.slice(0, capacity)
      if (chosen.length < capacity) {
        chosen = chosen.concat(rawQueries.slice(0, capacity - chosen.length))
      }
    } else {
      const initial = [visits.slice(0, 2), rawQueries.slice(0, 2)]
      chosen = initial.flat()
      const rest = [...visits.slice(2), ...rawQueries.slice(2)].sort(compareScored)
      if (chosen.length < capacity) {
        chosen = chosen.concat(rest.slice(0, capacity - chosen.length))
      }
    }
    chosen.sort(compareScored)
    return chosen.slice(0, capacity)
  }

  let tabCount = Math.min(allTabs.length, Math.min(3, limit))
  let suggestionItems: Scored[] = []
  while (true) {
    const selectedTabs = allTabs.slice(0, tabCount)
    const suppressedUrls = new Set<string>()
    for (const tab of selectedTabs) {
      const item = tab.scored.item
      if (item.kind === 'tab') {
        suppressedUrls.add(item.url)
      }
    }
    const capacity = Math.max(0, limit - tabCount)
    suggestionItems = selectSuggestions(suppressedUrls, capacity)
    if (suggestionItems.length >= capacity || tabCount >= allTabs.length || tabCount >= limit) {
      break
    }
    tabCount += 1
  }
  const chosen = [
    ...allTabs.slice(0, tabCount).map((entry) => entry.scored),
    ...suggestionItems
  ]
  return chosen.slice(0, limit).map((entry) => entry.item)
}

