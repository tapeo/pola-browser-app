/** Hostname for http(s) URLs, lowercased; null for other schemes or invalid URLs. */
export function previewHostOfUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null
    }
    return parsed.hostname ? parsed.hostname.toLowerCase() : null
  } catch {
    return null
  }
}

/**
 * Compares two hostnames the way app-tab external links do: equal, or equal
 * after ignoring one leading "www." prefix on either side.
 */
export function appLinkHostsMatch(sourceHost: string, targetHost: string): boolean {
  const source = sourceHost.toLowerCase()
  const target = targetHost.toLowerCase()
  if (source === target) {
    return true
  }
  return source === `www.${target}` || target === `www.${source}`
}

export function isExternalAppLink(sourceUrl: string, targetUrl: string): boolean {
  const source = previewHostOfUrl(sourceUrl)
  const target = previewHostOfUrl(targetUrl)
  if (!source || !target) {
    return false
  }
  return !appLinkHostsMatch(source, target)
}
