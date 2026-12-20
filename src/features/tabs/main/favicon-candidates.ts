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

export function faviconCandidates(declared: unknown, pageUrl: string): string[] {
  const candidates: string[] = []
  const seen = new Set<string>()
  if (Array.isArray(declared)) {
    for (const entry of declared) {
      if (typeof entry !== 'string' || entry === '' || isSvgFaviconUrl(entry) || seen.has(entry)) {
        continue
      }
      seen.add(entry)
      candidates.push(entry)
    }
  }
  const root = rootFaviconUrl(pageUrl)
  if (root && !seen.has(root)) {
    candidates.push(root)
  }
  return candidates
}
