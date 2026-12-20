import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

import { icoToPng } from '@/shared/main/ico'

export interface ChromeFavicons {
  byUrl: Map<string, string>
  byOrigin: Map<string, string>
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const MAX_DB_SIZE = 64 * 1024 * 1024
const MAX_FAVICON_LENGTH = 64 * 1024
const BITMAP_CHUNK = 200
const MAPPING_QUERY = 'SELECT page_url, icon_id FROM icon_mapping'

export function emptyChromeFavicons(): ChromeFavicons {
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
  parsed.username = ''
  parsed.password = ''
  return parsed.href
}

export function chromeFaviconFor(favicons: ChromeFavicons | undefined, url: string): string {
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

export function chromeFaviconDataUrl(buffer: Buffer): string | null {
  if (buffer.length >= PNG_SIGNATURE.length && buffer.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
    return pngDataUrl(buffer)
  }
  const png = icoToPng(buffer)
  if (!png) {
    return null
  }
  return pngDataUrl(png)
}

function iconIdOf(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value
  }
  if (typeof value === 'bigint') {
    return Number(value)
  }
  return null
}

function copyDatabase(source: string, dest: string): boolean {
  let stat: fs.Stats
  try {
    stat = fs.statSync(source)
  } catch {
    return false
  }
  if (!stat.isFile() || stat.size === 0 || stat.size > MAX_DB_SIZE) {
    return false
  }
  try {
    fs.copyFileSync(source, dest)
  } catch {
    return false
  }
  const journalSource = `${source}-journal`
  const journalDest = `${dest}-journal`
  try {
    const journalStat = fs.statSync(journalSource)
    if (journalStat.isFile() && journalStat.size <= MAX_DB_SIZE) {
      fs.copyFileSync(journalSource, journalDest)
    }
  } catch {}
  return true
}

function copySidecar(source: string, dest: string): void {
  try {
    const stat = fs.statSync(source)
    if (stat.isFile() && stat.size <= MAX_DB_SIZE) {
      fs.copyFileSync(source, dest)
    }
  } catch {}
}

function bitmapRowsFor(db: DatabaseSync, iconIds: number[]): Map<number, string | null> {
  const result = new Map<number, string | null>()
  for (let start = 0; start < iconIds.length; start += BITMAP_CHUNK) {
    const chunk = iconIds.slice(start, start + BITMAP_CHUNK)
    const placeholders = chunk.map(() => '?').join(', ')
    const query = `SELECT icon_id, image_data, width, last_updated FROM favicon_bitmaps WHERE icon_id IN (${placeholders}) AND image_data IS NOT NULL ORDER BY CASE WHEN width BETWEEN 32 AND 64 THEN 0 ELSE 1 END, width DESC, last_updated DESC`
    let rows: unknown[]
    try {
      rows = db.prepare(query).all(...chunk)
    } catch {
      continue
    }
    for (const row of rows) {
      if (row === null || typeof row !== 'object') {
        continue
      }
      const record = row as Record<string, unknown>
      const iconId = iconIdOf(record.icon_id)
      if (iconId === null || result.has(iconId)) {
        continue
      }
      const image = record.image_data
      let data: string | null = null
      if (image instanceof Uint8Array) {
        data = chromeFaviconDataUrl(Buffer.from(image))
      }
      result.set(iconId, data)
    }
  }
  return result
}

export function loadChromeIcons(profileDir: string, urls: Iterable<string>): ChromeFavicons {
  const wantedUrls = new Set<string>()
  const wantedOrigins = new Set<string>()
  for (const raw of urls) {
    const canonical = canonicalUrl(raw)
    if (!canonical) {
      continue
    }
    wantedUrls.add(canonical)
    wantedOrigins.add(new URL(canonical).origin)
  }
  if (wantedUrls.size === 0) {
    return emptyChromeFavicons()
  }
  const source = path.join(profileDir, 'Favicons')
  let tempDir: string
  try {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-chrome-icons-'))
  } catch {
    return emptyChromeFavicons()
  }
  const copy = path.join(tempDir, 'Favicons')
  let db: DatabaseSync | null = null
  try {
    if (!copyDatabase(source, copy)) {
      return emptyChromeFavicons()
    }
    copySidecar(`${source}-wal`, `${copy}-wal`)
    copySidecar(`${source}-shm`, `${copy}-shm`)
    try {
      db = new DatabaseSync(copy, { readOnly: true })
    } catch {
      return emptyChromeFavicons()
    }
    const urlIcons = new Map<string, number>()
    const originIcons = new Map<string, number>()
    const rows = db.prepare(MAPPING_QUERY).all()
    for (const row of rows) {
      if (row === null || typeof row !== 'object') {
        continue
      }
      const record = row as Record<string, unknown>
      const rawUrl = record.page_url
      const iconId = iconIdOf(record.icon_id)
      if (typeof rawUrl !== 'string' || iconId === null) {
        continue
      }
      const canonical = canonicalUrl(rawUrl)
      if (!canonical) {
        continue
      }
      if (wantedUrls.has(canonical) && !urlIcons.has(canonical)) {
        urlIcons.set(canonical, iconId)
      }
      const origin = new URL(canonical).origin
      if (wantedOrigins.has(origin) && !originIcons.has(origin)) {
        originIcons.set(origin, iconId)
      }
    }
    const iconIds = new Set<number>()
    for (const iconId of urlIcons.values()) {
      iconIds.add(iconId)
    }
    for (const iconId of originIcons.values()) {
      iconIds.add(iconId)
    }
    if (iconIds.size === 0) {
      return emptyChromeFavicons()
    }
    const bitmaps = bitmapRowsFor(db, [...iconIds])
    const favicons = emptyChromeFavicons()
    for (const [url, iconId] of urlIcons) {
      const data = bitmaps.get(iconId)
      if (data) {
        favicons.byUrl.set(url, data)
      }
    }
    for (const [origin, iconId] of originIcons) {
      const data = bitmaps.get(iconId)
      if (data) {
        favicons.byOrigin.set(origin, data)
      }
    }
    return favicons
  } catch {
    return emptyChromeFavicons()
  } finally {
    if (db) {
      try {
        db.close()
      } catch {}
    }
    try {
      fs.rmSync(tempDir, { recursive: true, force: true })
    } catch {}
  }
}
