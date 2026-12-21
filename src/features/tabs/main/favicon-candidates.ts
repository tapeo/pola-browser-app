export function isSvgFaviconUrl(url: string): boolean {
  const lower = url.toLowerCase()
  if (lower.startsWith('data:')) {
    return lower.startsWith('data:image/svg')
  }
  try {
    return new URL(url).pathname.toLowerCase().endsWith('.svg')
  } catch {
    return false
  }
}

export function rootFaviconUrl(pageUrl: string): string | null {
  try {
    const parsed = new URL(pageUrl)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null
    }
    return `${parsed.origin}/favicon.ico`
  } catch {
    return null
  }
}

export interface FaviconCandidateSource {
  declared?: unknown
  ordered?: unknown
  previous?: readonly string[]
  pageUrl: string
}

function textEntries(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return []
  }
  const entries: string[] = []
  for (const entry of value) {
    if (typeof entry === 'string' && entry !== '') {
      entries.push(entry)
    }
  }
  return entries
}

function candidateRank(url: string, previous: Set<string>): number {
  let rank = 0
  if (previous.has(url)) {
    rank += 2
  }
  if (isSvgFaviconUrl(url)) {
    rank += 1
  }
  return rank
}

interface RankedCandidate {
  url: string
  index: number
  rank: number
}

function compareCandidates(left: RankedCandidate, right: RankedCandidate): number {
  if (left.rank !== right.rank) {
    return left.rank - right.rank
  }
  return left.index - right.index
}

export function faviconCandidates(source: FaviconCandidateSource): string[] {
  const root = rootFaviconUrl(source.pageUrl)
  const previous = new Set(source.previous ?? [])
  const merged: string[] = []
  const seen = new Set<string>()
  const push = (url: string): void => {
    if (url === root || seen.has(url)) {
      return
    }
    seen.add(url)
    merged.push(url)
  }
  for (const url of textEntries(source.ordered)) {
    push(url)
  }
  for (const url of textEntries(source.declared)) {
    push(url)
  }
  const ranked = merged
    .map((url, index): RankedCandidate => ({ url, index, rank: candidateRank(url, previous) }))
    .sort(compareCandidates)
    .map((candidate) => candidate.url)
  if (root) {
    ranked.push(root)
  }
  return ranked
}
