import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'

import { faviconDataUrl, loadSafariIcons, safariFaviconFor, emptySafariFavicons } from './safari-icons'

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const ICON_UUID = 'E31F443C-3D46-4F18-89E9-409A799CC584'

function buildIco(): Buffer {
  const width = 1
  const dib = Buffer.alloc(40 + 4 + 4)
  dib.writeUInt32LE(40, 0)
  dib.writeInt32LE(width, 4)
  dib.writeInt32LE(width * 2, 8)
  dib.writeUInt16LE(1, 12)
  dib.writeUInt16LE(32, 14)
  const header = Buffer.alloc(22)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(1, 4)
  header.writeUInt8(width, 6)
  header.writeUInt8(width, 7)
  header.writeUInt16LE(32, 12)
  header.writeUInt32LE(dib.length, 14)
  header.writeUInt32LE(22, 18)
  return Buffer.concat([header, dib])
}

function iconFileFor(uuid: string): string {
  return createHash('md5').update(uuid).digest('hex').toUpperCase()
}

function createCache(dir: string, rows: { pageUrl: string; uuid: string }[], icons: Record<string, Buffer>): void {
  const db = new DatabaseSync(path.join(dir, 'favicons.db'))
  db.exec(
    'CREATE TABLE page_url (url TEXT NOT NULL UNIQUE, uuid TEXT NOT NULL); CREATE TABLE icon_info (uuid TEXT PRIMARY KEY NOT NULL, url TEXT NOT NULL, timestamp INTEGER, width INTEGER DEFAULT 0, height INTEGER DEFAULT 0, has_generated_representations INTEGER DEFAULT 0);'
  )
  fs.mkdirSync(path.join(dir, 'favicons'), { recursive: true })
  for (const row of rows) {
    db.prepare('INSERT INTO page_url (url, uuid) VALUES (?, ?)').run(row.pageUrl, row.uuid)
    db.prepare('INSERT OR IGNORE INTO icon_info (uuid, url, timestamp) VALUES (?, ?, ?)').run(
      row.uuid,
      'https://site.test/favicon.ico',
      1
    )
  }
  db.close()
  for (const [uuid, icon] of Object.entries(icons)) {
    fs.writeFileSync(path.join(dir, 'favicons', iconFileFor(uuid)), icon)
  }
}

describe('Safari favicons', () => {
  it('converts ICO bytes to a PNG data URL and passes PNG bytes through', () => {
    const fromIco = faviconDataUrl(buildIco())
    expect(fromIco?.startsWith('data:image/png;base64,')).toBe(true)
    if (fromIco) {
      const png = Buffer.from(fromIco.split(',')[1], 'base64')
      expect(png.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)).toBe(true)
    }
    const png = Buffer.concat([PNG_SIGNATURE, Buffer.from('payload')])
    expect(faviconDataUrl(png)).toBe(`data:image/png;base64,${png.toString('base64')}`)
    expect(faviconDataUrl(Buffer.from('not an icon'))).toBeNull()
  })

  it('loads cached icons by exact URL and origin, skipping rows without a usable file', async () => {
    const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'pola-safari-icons-'))
    try {
      const missingUuid = '11111111-1111-1111-1111-111111111111'
      createCache(
        dir,
        [
          { pageUrl: 'https://site.test/page', uuid: ICON_UUID },
          { pageUrl: 'https://site.test/other', uuid: ICON_UUID },
          { pageUrl: 'https://missing.test/', uuid: missingUuid }
        ],
        { [ICON_UUID]: buildIco() }
      )
      const favicons = loadSafariIcons(dir)
      const icon = safariFaviconFor(favicons, 'https://site.test/page')
      expect(icon.startsWith('data:image/png;base64,')).toBe(true)
      expect(safariFaviconFor(favicons, 'https://site.test/other')).toBe(icon)
      expect(safariFaviconFor(favicons, 'https://site.test/unknown')).toBe(icon)
      expect(safariFaviconFor(favicons, 'https://missing.test/')).toBe('')
      expect(safariFaviconFor(favicons, 'https://elsewhere.test/')).toBe('')
      expect(safariFaviconFor(emptySafariFavicons(), 'https://site.test/page')).toBe('')
      expect(safariFaviconFor(undefined, 'https://site.test/page')).toBe('')
    } finally {
      await fs.promises.rm(dir, { recursive: true, force: true })
    }
  })

  it('returns an empty index when the cache is missing or unreadable', async () => {
    const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'pola-safari-icons-'))
    try {
      expect(loadSafariIcons(path.join(dir, 'absent')).byUrl.size).toBe(0)
      await fs.promises.writeFile(path.join(dir, 'favicons.db'), 'not sqlite')
      expect(loadSafariIcons(dir).byOrigin.size).toBe(0)
    } finally {
      await fs.promises.rm(dir, { recursive: true, force: true })
    }
  })
})
