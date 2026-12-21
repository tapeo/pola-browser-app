import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import type { SliceRegistration } from '@/shared/main/store'
import { MAX_COMPRESSED_BYTES, SYNC_FORMAT, SYNC_FORMAT_VERSION } from '../shared/schema'
import { SYNCED_SLICES } from '../shared/scope'
import type { SyncEnvelope } from '../shared/types'
import { buildLocalEnvelope, contentHash, decodeEnvelope, encodeEnvelope } from './payload'

function tempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'pola-sync-payload-'))
}

function sliceData(): Record<string, unknown> {
  return {
    profiles: { profiles: [{ id: 'p1', name: 'Personal', emoji: '🐸', color: 'blue', createdAt: 1 }] },
    tabs: { tabs: {} },
    spaces: {
      spaces: [{ id: 's1', name: 'Home', emoji: '🏠', defaultProfileId: 'p1' }],
      folders: [],
      placements: {},
      activeSpaceId: 's1',
      activeTabIdBySpace: {}
    },
    themes: { mode: 'system', lightId: 'system', darkId: 'system' },
    panel: { url: '', profileId: 'p1', width: 400, open: false },
    settings: {
      language: 'system',
      searchEngine: 'google',
      customSearchUrl: '',
      downloadDir: '/Users/me/Downloads',
      downloadPrompt: 'confirm',
      sidebarWidth: 268,
      sidebarVisible: true,
      suggestionsEnabled: true,
      statisticsEnabled: true,
      historyEnabled: true
    }
  }
}

function registrations(overrides: Partial<Record<string, Partial<SliceRegistration>>> = {}): SliceRegistration[] {
  return SYNCED_SLICES.map((name) => ({
    name,
    version: 1,
    schema: z.any(),
    ...overrides[name]
  }))
}

function localEnvelope(dir: string): SyncEnvelope {
  const data = sliceData()
  return buildLocalEnvelope({
    dir,
    listSlices: () => registrations(),
    readSlice: (name) => ({ version: 1, data: data[name] }),
    deviceId: 'device-1',
    deviceName: 'Mac',
    appVersion: '0.1.0',
    now: 1000
  })
}

describe('sync payload', () => {
  it('builds a snapshot with the allowlist, themes and shortcuts, stripped downloadDir', async () => {
    const dir = tempDir()
    fs.mkdirSync(path.join(dir, 'themes'), { recursive: true })
    fs.writeFileSync(path.join(dir, 'themes', 'mine.json'), '{"name":"Mine"}')
    fs.writeFileSync(path.join(dir, 'themes', 'theme.schema.json'), '{}')
    fs.writeFileSync(path.join(dir, 'themes', 'broken.json'), '{oops')
    fs.writeFileSync(path.join(dir, 'keybindings.json'), '{"tabs.reload":["Cmd+K"]}')

    const envelope = localEnvelope(dir)
    expect(envelope.format).toBe(SYNC_FORMAT)
    expect(envelope.formatVersion).toBe(SYNC_FORMAT_VERSION)
    expect(envelope.deviceId).toBe('device-1')
    expect(Object.keys(envelope.slices).sort()).toEqual([...SYNCED_SLICES].sort())
    expect((envelope.slices.settings.data as { downloadDir: string }).downloadDir).toBe('')
    expect(Object.keys(envelope.files.themes)).toEqual(['mine.json'])
    expect(envelope.files.keybindings).toBe('{"tabs.reload":["Cmd+K"]}')
    expect(envelope.contentHash).toBe(contentHash(envelope.slices, envelope.files))
  })

  it('roundtrips through gzip', async () => {
    const dir = tempDir()
    const envelope = localEnvelope(dir)
    const decoded = decodeEnvelope(encodeEnvelope(envelope), registrations())
    expect(decoded.ok).toBe(true)
    if (!decoded.ok) {
      return
    }
    expect(decoded.envelope.contentHash).toBe(envelope.contentHash)
    expect(decoded.counts).toEqual({ spaces: 1, tabs: 0, profiles: 1 })
    expect(decoded.data.profiles.profiles[0].name).toBe('Personal')
  })

  it('rejects a payload whose hash or content is not ours', async () => {
    const envelope = localEnvelope(tempDir())
    const badHash = encodeEnvelope({ ...envelope, contentHash: 'deadbeef' })
    const hashResult = decodeEnvelope(badHash, registrations())
    expect(hashResult.ok).toBe(false)
    if (!hashResult.ok) {
      expect(hashResult.code).toBe('unreadable')
    }
    const notGzip = decodeEnvelope(Buffer.from('plain json'), registrations())
    expect(notGzip.ok).toBe(false)
    const oversized = decodeEnvelope(Buffer.alloc(MAX_COMPRESSED_BYTES + 10, 0x1f), registrations())
    expect(oversized.ok).toBe(false)
  })

  it('refuses files made by a newer Pola', async () => {
    const envelope = localEnvelope(tempDir())
    const newerFormat = encodeEnvelope({ ...envelope, formatVersion: 2 as unknown as 1 })
    const formatResult = decodeEnvelope(newerFormat, registrations())
    expect(formatResult.ok).toBe(false)
    if (!formatResult.ok) {
      expect(formatResult.code).toBe('newer')
    }
    const newerSlice = encodeEnvelope(envelope)
    const raw = JSON.parse(zlib.gunzipSync(newerSlice).toString('utf8')) as SyncEnvelope
    raw.slices.tabs = { v: 9, data: { tabs: {} } }
    raw.contentHash = contentHash(raw.slices, raw.files)
    const sliceResult = decodeEnvelope(zlib.gzipSync(Buffer.from(JSON.stringify(raw))), registrations())
    expect(sliceResult.ok).toBe(false)
    if (!sliceResult.ok) {
      expect(sliceResult.code).toBe('newer')
    }
    const unknownSlice = JSON.parse(zlib.gunzipSync(newerSlice).toString('utf8')) as SyncEnvelope
    unknownSlice.slices.extra = { v: 1, data: {} }
    unknownSlice.contentHash = contentHash(unknownSlice.slices, unknownSlice.files)
    const unknownResult = decodeEnvelope(zlib.gzipSync(Buffer.from(JSON.stringify(unknownSlice))), registrations())
    expect(unknownResult.ok).toBe(false)
    if (!unknownResult.ok) {
      expect(unknownResult.code).toBe('newer')
    }
  })

  it('applies slice migrations and validates slices against their schema', async () => {
    const dir = tempDir()
    const envelope = localEnvelope(dir)
    const raw = JSON.parse(JSON.stringify(envelope)) as SyncEnvelope
    raw.slices.themes = { v: 1, data: { mode: 'system' } }
    raw.contentHash = contentHash(raw.slices, raw.files)
    const bytes = zlib.gzipSync(Buffer.from(JSON.stringify(raw)))
    const migrated = decodeEnvelope(
      bytes,
      registrations({
        themes: {
          version: 2,
          schema: z.object({ mode: z.string(), lightId: z.string(), darkId: z.string() }),
          migrate: () => ({ mode: 'system', lightId: 'system', darkId: 'system' })
        }
      })
    )
    expect(migrated.ok).toBe(true)
    const rejected = decodeEnvelope(
      bytes,
      registrations({
        themes: { schema: z.object({ mode: z.string(), lightId: z.string(), darkId: z.string() }) }
      })
    )
    expect(rejected.ok).toBe(false)
  })
})
