import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

import { icoToPng } from '@/shared/main/ico'

export interface SafariFavicons {
  byUrl: Map<string, string>
  byOrigin: Map<string, string>
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const MAX_ICON_FILE_SIZE = 512 * 1024
const MAX_FAVICON_LENGTH = 64 * 1024
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ICON_QUERY =
  'SELECT page_url.url AS page_url, page_url.uuid AS uuid FROM page_url JOIN icon_info ON icon_info.uuid = page_url.uuid ORDER BY icon_info.timestamp DESC'

export function emptySafariFavicons(): SafariFavicons {
  return { byUrl: new Map(), byOrigin: new Map() }
}

function canonicalUrl(raw: string): string | null {
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    return null
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null
  }
  return parsed.href
}

export function safariFaviconFor(favicons: SafariFavicons | undefined, url: string): string {
  if (!favicons) {
    return ''
  }
  const canonical = canonicalUrl(url)
  if (!canonical) {
    return ''
  }
  const exact = favicons.byUrl.get(canonical)
  if (exact) {
    return exact
  }
  return favicons.byOrigin.get(new URL(canonical).origin) ?? ''
}

function pngDataUrl(png: Buffer): string | null {
  const dataUrl = `data:image/png;base64,${png.toString('base64')}`
  if (dataUrl.length > MAX_FAVICON_LENGTH) {
    return null
  }
  return dataUrl
}

export function faviconDataUrl(buffer: Buffer): string | null {
  if (buffer.length >= PNG_SIGNATURE.length && buffer.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
    return pngDataUrl(buffer)
  }
  const png = icoToPng(buffer)
  if (!png) {
    return null
  }
  return pngDataUrl(png)
}

function iconFilename(uuid: string): string | null {
  if (!UUID_PATTERN.test(uuid)) {
    return null
  }
  return createHash('md5').update(uuid).digest('hex').toUpperCase()
}

function readIcon(iconsDirectory: string, uuid: string): string | null {
  const filename = iconFilename(uuid)
  if (!filename) {
    return null
  }
  const file = path.join(iconsDirectory, filename)
  let stats: fs.Stats
  try {
    stats = fs.statSync(file)
  } catch {
    return null
  }
  if (!stats.isFile() || stats.size === 0 || stats.size > MAX_ICON_FILE_SIZE) {
    return null
  }
  let buffer: Buffer
  try {
    buffer = fs.readFileSync(file)
  } catch {
    return null
  }
  return faviconDataUrl(buffer)
}

function openReadOnly(file: string): DatabaseSync | null {
  try {
    return new DatabaseSync(file, { readOnly: true })
  } catch {
    return null
  }
}

export function loadSafariIcons(cacheDirectory: string): SafariFavicons {
  const favicons = emptySafariFavicons()
  const db = openReadOnly(path.join(cacheDirectory, 'favicons.db'))
  if (!db) {
    return favicons
  }
  const iconsDirectory = path.join(cacheDirectory, 'favicons')
  const icons = new Map<string, string | null>()
  const dataFor = (uuid: string): string | null => {
    if (icons.has(uuid)) {
      return icons.get(uuid) ?? null
    }
    const data = readIcon(iconsDirectory, uuid)
    icons.set(uuid, data)
    return data
  }
  try {
    const rows = db.prepare(ICON_QUERY).all()
    for (const row of rows) {
      const rawUrl = row.page_url
      const uuid = row.uuid
      if (typeof rawUrl !== 'string' || typeof uuid !== 'string') {
        continue
      }
      const url = canonicalUrl(rawUrl)
      if (!url) {
        continue
      }
      const data = dataFor(uuid)
      if (!data) {
        continue
      }
      if (!favicons.byUrl.has(url)) {
        favicons.byUrl.set(url, data)
      }
      const origin = new URL(url).origin
      if (!favicons.byOrigin.has(origin)) {
        favicons.byOrigin.set(origin, data)
      }
    }
  } catch {
    return emptySafariFavicons()
  } finally {
    try {
      db.close()
    } catch {}
  }
  return favicons
}
