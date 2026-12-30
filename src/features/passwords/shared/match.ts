import { getDomain } from 'tldts'
import type { PasswordEntry } from './types'

export function isSecureScheme(url: string): boolean {
  try {
    return new URL(url).protocol === 'https:'
  } catch {
    return false
  }
}

export function hostnameOfUrl(url: string): string {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return ''
    }
    return parsed.hostname.toLowerCase()
  } catch {
    return ''
  }
}

export function hostnameOfSite(site: string): string {
  const value = site.trim().toLowerCase()
  let candidate = value
  if (!value.includes('://')) {
    candidate = `https://${value}`
  }
  try {
    const parsed = new URL(candidate)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return ''
    }
    return parsed.hostname.toLowerCase()
  } catch {
    return ''
  }
}

export function registrableDomain(host: string): string {
  const normalized = host.trim().toLowerCase()
  if (!normalized) {
    return ''
  }
  let domain: string | null = null
  try {
    domain = getDomain(normalized, { allowPrivateDomains: true })
  } catch {
    domain = null
  }
  if (!domain) {
    return normalized
  }
  return domain.toLowerCase()
}

export function sameSiteUrls(firstUrl: string, secondUrl: string): boolean {
  const first = hostnameOfUrl(firstUrl)
  const second = hostnameOfUrl(secondUrl)
  if (!first || !second) {
    return false
  }
  if (first === second) {
    return true
  }
  return registrableDomain(first) === registrableDomain(second)
}

export function normalizeHost(host: string): string {
  const normalized = host.trim().toLowerCase()
  if (normalized.startsWith('www.')) {
    return normalized.slice(4)
  }
  return normalized
}

export function isSiteBlocked(blockedSites: readonly string[], pageUrl: string): boolean {
  const host = hostnameOfUrl(pageUrl)
  if (!host) {
    return false
  }
  const normalized = normalizeHost(host)
  for (const blocked of blockedSites) {
    if (normalizeHost(blocked) === normalized) {
      return true
    }
  }
  return false
}

export function entryMatchesPage(entry: PasswordEntry, pageUrl: string): 'exact' | 'domain' | null {
  const pageHost = hostnameOfUrl(pageUrl)
  if (!pageHost) {
    return null
  }
  const entryHost = hostnameOfUrl(entry.url) || hostnameOfSite(entry.site)
  if (!entryHost) {
    return null
  }
  if (pageHost === entryHost) {
    return 'exact'
  }
  if (registrableDomain(pageHost) === registrableDomain(entryHost)) {
    return 'domain'
  }
  return null
}

export function suggestEntries(entries: readonly PasswordEntry[], pageUrl: string): PasswordEntry[] {
  const pageHost = hostnameOfUrl(pageUrl)
  if (!pageHost) {
    return []
  }
  const pageSecure = isSecureScheme(pageUrl)
  const exact: PasswordEntry[] = []
  const domain: PasswordEntry[] = []
  for (const entry of entries) {
    if (!pageSecure && entry.secured) {
      continue
    }
    const match = entryMatchesPage(entry, pageUrl)
    if (match === 'exact') {
      exact.push(entry)
    } else if (match === 'domain') {
      domain.push(entry)
    }
  }
  exact.sort((left, right) => right.lastUsedAt - left.lastUsedAt)
  domain.sort((left, right) => right.lastUsedAt - left.lastUsedAt)
  return [...exact, ...domain]
}

export function siteForPage(pageUrl: string): string {
  return hostnameOfUrl(pageUrl)
}

export function originForPage(pageUrl: string): string {
  try {
    const parsed = new URL(pageUrl)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return ''
    }
    return parsed.origin
  } catch {
    return ''
  }
}
