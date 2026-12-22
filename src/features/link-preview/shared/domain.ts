import { getDomain } from 'tldts'

function parseHttp(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null
    }
    if (!parsed.hostname) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

export function previewableUrl(rawUrl: string): boolean {
  return parseHttp(rawUrl) !== null
}

function normalizedHost(parsed: URL): string {
  const host = parsed.hostname.toLowerCase()
  if (host.startsWith('www.')) {
    return host.slice(4)
  }
  return host
}

/** Registrable domain (eTLD+1), falling back to the host for IPs and localhost. */
export function registrableDomain(rawUrl: string): string | null {
  const parsed = parseHttp(rawUrl)
  if (!parsed) {
    return null
  }
  const host = normalizedHost(parsed)
  const domain = getDomain(host, { allowPrivateDomains: true })
  return domain ? domain.toLowerCase() : host
}

/** True when the target opens a different site (eTLD+1) than the source page. */
export function isOtherSite(sourceUrl: string, targetUrl: string): boolean {
  const source = registrableDomain(sourceUrl)
  const target = registrableDomain(targetUrl)
  if (!target) {
    return false
  }
  if (!source) {
    return true
  }
  return source !== target
}

/** True when the target host differs from the source page host. */
export function isOtherHost(sourceUrl: string, targetUrl: string): boolean {
  const source = parseHttp(sourceUrl)
  const target = parseHttp(targetUrl)
  if (!target) {
    return false
  }
  if (!source) {
    return true
  }
  return normalizedHost(source) !== normalizedHost(target)
}
