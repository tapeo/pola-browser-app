import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { isWindowsDrivePath } from '@/shared/common/platform'
import { parseThemeLink, themeLinkFor } from '@/shared/common/theme-links'

const ACCEPTED_PROTOCOLS = new Set(['http:', 'https:', 'file:'])
const URL_SCHEME_PREFIX = /^[a-zA-Z][a-zA-Z0-9+.-]*:/

export function isRejectedLaunchScheme(raw: string): boolean {
  if (isWindowsDrivePath(raw)) {
    return false
  }
  return URL_SCHEME_PREFIX.test(raw)
}

export function toIncomingUrl(raw: string): string | null {
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    return null
  }
  if (parsed.protocol === 'pola:') {
    const themeId = parseThemeLink(raw)
    if (themeId) {
      return themeLinkFor(themeId)
    }
    return null
  }
  if (!ACCEPTED_PROTOCOLS.has(parsed.protocol)) {
    return null
  }
  if (parsed.protocol === 'file:' && parsed.pathname === '/') {
    return null
  }
  return parsed.href
}

export function toFileUrl(filePath: string): string | null {
  if (!filePath || filePath.startsWith('-')) {
    return null
  }
  let resolved: string
  try {
    resolved = path.resolve(filePath)
    if (!fs.statSync(resolved).isFile()) {
      return null
    }
  } catch {
    return null
  }
  return pathToFileURL(resolved).href
}

export function toLaunchUrl(
  raw: string,
  baseDir?: string,
  fileUrlResolver: (candidate: string) => string | null = toFileUrl
): string | null {
  const url = toIncomingUrl(raw)
  if (url) {
    return url
  }
  if (isRejectedLaunchScheme(raw)) {
    return null
  }
  let candidate: string
  if (baseDir && !isWindowsDrivePath(raw)) {
    candidate = path.resolve(baseDir, raw)
  } else {
    candidate = raw
  }
  return fileUrlResolver(candidate)
}

export class LaunchUrlQueue {
  private pending: string[] = []
  private opener: ((url: string) => void) | null = null

  push(raw: string): void {
    const url = toIncomingUrl(raw)
    if (!url) {
      return
    }
    if (this.opener) {
      this.opener(url)
      return
    }
    this.pending.push(url)
  }

  markReady(opener: (url: string) => void): void {
    this.opener = opener
    const queued = this.pending
    this.pending = []
    for (const url of queued) {
      opener(url)
    }
  }
}
