import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { DatabaseSync } from 'node:sqlite'
import { afterEach, describe, expect, it } from 'vitest'

import {
  chromeFaviconDataUrl,
  chromeFaviconFor,
  emptyChromeFavicons,
  loadChromeIcons
} from './chrome-icons'

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const created: string[] = []

function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chrome-icons-test-'))
  created.push(dir)
  return dir
}

afterEach(() => {
  for (const dir of created.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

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

function buildPng(payload: string): Buffer {
  return Buffer.concat([PNG_SIGNATURE, Buffer.from(payload)])
}

interface MappingRow {
  pageUrl: string
  iconId: number
}

interface BitmapRow {
  iconId: number
  image: Buffer | null
  width: number
  lastUpdated: number | bigint
}

function createFaviconsDb(profileDir: string, mappings: MappingRow[], bitmaps: BitmapRow[]): void {
  const db = new DatabaseSync(path.join(profileDir, 'Favicons'))
  db.exec(
    'CREATE TABLE icon_mapping (id INTEGER PRIMARY KEY AUTOINCREMENT, page_url TEXT NOT NULL, icon_id INTEGER NOT NULL); CREATE TABLE favicon_bitmaps (id INTEGER PRIMARY KEY AUTOINCREMENT, icon_id INTEGER NOT NULL, last_updated INTEGER NOT NULL, image_data BLOB, width INTEGER NOT NULL, height INTEGER NOT NULL, last_requested INTEGER);'
  )
  for (const mapping of mappings) {
    db.prepare('INSERT INTO icon_mapping (page_url, icon_id) VALUES (?, ?)').run(mapping.pageUrl, mapping.iconId)
  }
  for (const bitmap of bitmaps) {
    db.prepare(
      'INSERT INTO favicon_bitmaps (icon_id, last_updated, image_data, width, height) VALUES (?, ?, ?, ?, ?)'
    ).run(bitmap.iconId, bitmap.lastUpdated, bitmap.image, bitmap.width, bitmap.width)
  }
  db.close()
}

function tempChromeDirs(): string[] {
  return fs.readdirSync(os.tmpdir()).filter((name) => name.startsWith('pola-chrome-icons-'))
}

describe('Chrome favicons', () => {
  it('converts ICO bytes to PNG and passes PNG through, dropping oversized icons', () => {
    const fromIco = chromeFaviconDataUrl(buildIco())
    expect(fromIco?.startsWith('data:image/png;base64,')).toBe(true)
    const png = buildPng('payload')
    expect(chromeFaviconDataUrl(png)).toBe(`data:image/png;base64,${png.toString('base64')}`)
    expect(chromeFaviconDataUrl(Buffer.from('not an icon'))).toBeNull()
    expect(chromeFaviconDataUrl(buildPng('x'.repeat(64 * 1024)))).toBeNull()
  })

  it('picks the best bitmap, matches exact URL first and cleans temp folders', () => {
    const dir = tempDir()
    const before = tempChromeDirs()
    const ico = buildIco()
    const wide = buildPng('wide')
    const small = buildPng('small')
    const exact = buildPng('exact')
    createFaviconsDb(
      dir,
      [
        { pageUrl: 'https://exact.test/page', iconId: 1 },
        { pageUrl: 'https://origin.test/known', iconId: 2 }
      ],
      [
        { iconId: 1, image: exact, width: 16, lastUpdated: 50 },
        { iconId: 1, image: ico, width: 32, lastUpdated: 10 },
        { iconId: 1, image: small, width: 32, lastUpdated: 5 },
        { iconId: 2, image: wide, width: 64, lastUpdated: 1 },
        { iconId: 2, image: small, width: 100, lastUpdated: 99 }
      ]
    )
    const favicons = loadChromeIcons(dir, ['https://exact.test/page', 'https://origin.test/other'])
    expect(favicons.byUrl.get('https://exact.test/page')).toBe(chromeFaviconDataUrl(ico))
    expect(favicons.byOrigin.get('https://origin.test')).toBe(`data:image/png;base64,${wide.toString('base64')}`)
    expect(chromeFaviconFor(favicons, 'https://exact.test/page')).toBe(chromeFaviconDataUrl(ico))
    expect(chromeFaviconFor(favicons, 'https://origin.test/anything')).toBe(
      `data:image/png;base64,${wide.toString('base64')}`
    )
    expect(chromeFaviconFor(favicons, 'https://other.test/')).toBe('')
    expect(chromeFaviconFor(emptyChromeFavicons(), 'https://exact.test/page')).toBe('')
    expect(chromeFaviconFor(undefined, 'https://exact.test/page')).toBe('')
    expect(tempChromeDirs()).toEqual(before)
  })

  it('reads bitmaps dated with Chrome microsecond timestamps beyond the safe integer range', () => {
    const dir = tempDir()
    const icon = buildPng('dated')
    createFaviconsDb(
      dir,
      [{ pageUrl: 'https://dated.test/', iconId: 1 }],
      [{ iconId: 1, image: icon, width: 32, lastUpdated: 13442431687434191n }]
    )
    const favicons = loadChromeIcons(dir, ['https://dated.test/'])
    expect(favicons.byUrl.get('https://dated.test/')).toBe(chromeFaviconDataUrl(icon))
  })

  it('returns an empty index for missing or corrupt databases and for no URLs', () => {
    const dir = tempDir()
    expect(loadChromeIcons(path.join(dir, 'absent'), ['https://a.test/']).byUrl.size).toBe(0)
    fs.writeFileSync(path.join(dir, 'Favicons'), 'not sqlite')
    expect(loadChromeIcons(dir, ['https://a.test/']).byOrigin.size).toBe(0)
    expect(loadChromeIcons(dir, []).byUrl.size).toBe(0)
  })
})
