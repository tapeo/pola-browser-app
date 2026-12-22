import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import type { SliceRegistration } from '@/shared/main/store'
import { MAX_COMPRESSED_BYTES, SYNC_CONTAINER_VERSION, SYNC_FORMAT, SYNC_FORMAT_VERSION } from '../shared/schema'
import { SYNCED_SLICES } from '../shared/scope'
import type { SyncEnvelope } from '../shared/types'
import { buildLocalEnvelope, contentHash, decodeEnvelope, encodeEnvelope } from './payload'

const PASSPHRASE = 'correct horse battery staple'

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
      historyEnabled: true,
      linkPreviewAuto: true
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

function legacyBytes(envelope: SyncEnvelope): Buffer {
  return zlib.gzipSync(Buffer.from(JSON.stringify(envelope), 'utf8'))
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

  it('roundtrips through an authenticated encrypted envelope', async () => {
    const dir = tempDir()
    const envelope = localEnvelope(dir)
    const bytes = encodeEnvelope(envelope, PASSPHRASE)
    const outer = JSON.parse(zlib.gunzipSync(bytes).toString('utf8')) as Record<string, unknown>
    expect(outer.format).toBe(SYNC_FORMAT)
    expect(outer.formatVersion).toBe(SYNC_CONTAINER_VERSION)
    expect(outer.ciphertext).toBeTypeOf('string')
    expect(JSON.stringify(outer)).not.toContain('Personal')
    expect(JSON.stringify(outer)).not.toContain('example')
    const decoded = decodeEnvelope(bytes, registrations(), { passphrase: PASSPHRASE })
    expect(decoded.ok).toBe(true)
    if (!decoded.ok) {
      return
    }
    expect(decoded.legacy).toBe(false)
    expect(decoded.envelope.contentHash).toBe(envelope.contentHash)
    expect(decoded.counts).toEqual({ spaces: 1, tabs: 0, profiles: 1 })
    expect(decoded.data.profiles.profiles[0].name).toBe('Personal')
  })

  it('uses a fresh salt and iv for every upload', async () => {
    const envelope = localEnvelope(tempDir())
    const first = JSON.parse(zlib.gunzipSync(encodeEnvelope(envelope, PASSPHRASE)).toString('utf8')) as {
      encryption: { salt: string; iv: string }
    }
    const second = JSON.parse(zlib.gunzipSync(encodeEnvelope(envelope, PASSPHRASE)).toString('utf8')) as {
      encryption: { salt: string; iv: string }
    }
    expect(first.encryption.salt).not.toBe(second.encryption.salt)
    expect(first.encryption.iv).not.toBe(second.encryption.iv)
  })

  it('rejects a wrong passphrase and a missing passphrase', async () => {
    const envelope = localEnvelope(tempDir())
    const bytes = encodeEnvelope(envelope, PASSPHRASE)
    const wrong = decodeEnvelope(bytes, registrations(), { passphrase: 'wrong passphrase' })
    expect(wrong.ok).toBe(false)
    if (!wrong.ok) {
      expect(wrong.code).toBe('wrongPassphrase')
    }
    const missing = decodeEnvelope(bytes, registrations())
    expect(missing.ok).toBe(false)
    if (!missing.ok) {
      expect(missing.code).toBe('passphraseRequired')
    }
  })

  it('reads legacy unencrypted envelopes and reports them as legacy', async () => {
    const envelope = localEnvelope(tempDir())
    const legacy = decodeEnvelope(legacyBytes(envelope), registrations(), { passphrase: PASSPHRASE })
    expect(legacy.ok).toBe(true)
    if (!legacy.ok) {
      return
    }
    expect(legacy.legacy).toBe(true)
    expect(legacy.envelope.contentHash).toBe(envelope.contentHash)
  })

  it('rejects a payload whose hash, ciphertext or content is not ours', async () => {
    const envelope = localEnvelope(tempDir())
    const badHash = encodeEnvelope({ ...envelope, contentHash: 'deadbeef' }, PASSPHRASE)
    const hashResult = decodeEnvelope(badHash, registrations(), { passphrase: PASSPHRASE })
    expect(hashResult.ok).toBe(false)
    if (!hashResult.ok) {
      expect(hashResult.code).toBe('unreadable')
    }

    const bytes = encodeEnvelope(envelope, PASSPHRASE)
    const outer = JSON.parse(zlib.gunzipSync(bytes).toString('utf8')) as {
      ciphertext: string
      encryption: { tag: string }
    }
    const ciphertext = Buffer.from(outer.ciphertext, 'base64')
    ciphertext[0] ^= 1
    outer.ciphertext = ciphertext.toString('base64')
    const tampered = zlib.gzipSync(Buffer.from(JSON.stringify(outer)))
    const tamperedResult = decodeEnvelope(tampered, registrations(), { passphrase: PASSPHRASE })
    expect(tamperedResult.ok).toBe(false)
    if (!tamperedResult.ok) {
      expect(tamperedResult.code).toBe('wrongPassphrase')
    }

    outer.ciphertext = 'not base64'
    outer.encryption.tag = 'AA=='
    const malformed = zlib.gzipSync(Buffer.from(JSON.stringify(outer)))
    expect(decodeEnvelope(malformed, registrations(), { passphrase: PASSPHRASE }).ok).toBe(false)

    const notGzip = decodeEnvelope(Buffer.from('plain json'), registrations())
    expect(notGzip.ok).toBe(false)
    const oversized = decodeEnvelope(Buffer.alloc(MAX_COMPRESSED_BYTES + 10, 0x1f), registrations())
    expect(oversized.ok).toBe(false)
  })

  it('refuses files made by a newer Pola', async () => {
    const envelope = localEnvelope(tempDir())
    const newerFormat = legacyBytes({ ...envelope, formatVersion: 3 as unknown as 1 })
    const formatResult = decodeEnvelope(newerFormat, registrations())
    expect(formatResult.ok).toBe(false)
    if (!formatResult.ok) {
      expect(formatResult.code).toBe('newer')
    }
    const encryptedBytes = encodeEnvelope(envelope, PASSPHRASE)
    const outer = JSON.parse(zlib.gunzipSync(encryptedBytes).toString('utf8')) as {
      encryption: { version: number }
    }
    outer.encryption.version = 2
    const newerEncryption = zlib.gzipSync(Buffer.from(JSON.stringify(outer)))
    const encryptionResult = decodeEnvelope(newerEncryption, registrations(), { passphrase: PASSPHRASE })
    expect(encryptionResult.ok).toBe(false)
    if (!encryptionResult.ok) {
      expect(encryptionResult.code).toBe('newer')
    }

    const raw = JSON.parse(JSON.stringify(envelope)) as SyncEnvelope
    raw.slices.tabs = { v: 9, data: { tabs: {} } }
    raw.contentHash = contentHash(raw.slices, raw.files)
    const sliceResult = decodeEnvelope(encodeEnvelope(raw, PASSPHRASE), registrations(), { passphrase: PASSPHRASE })
    expect(sliceResult.ok).toBe(false)
    if (!sliceResult.ok) {
      expect(sliceResult.code).toBe('newer')
    }
    const unknown = JSON.parse(JSON.stringify(envelope)) as SyncEnvelope
    unknown.slices.extra = { v: 1, data: {} }
    unknown.contentHash = contentHash(unknown.slices, unknown.files)
    const unknownResult = decodeEnvelope(encodeEnvelope(unknown, PASSPHRASE), registrations(), {
      passphrase: PASSPHRASE
    })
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
    const bytes = encodeEnvelope(raw, PASSPHRASE)
    const migrated = decodeEnvelope(
      bytes,
      registrations({
        themes: {
          version: 2,
          schema: z.object({ mode: z.string(), lightId: z.string(), darkId: z.string() }),
          migrate: () => ({ mode: 'system', lightId: 'system', darkId: 'system' })
        }
      }),
      { passphrase: PASSPHRASE }
    )
    expect(migrated.ok).toBe(true)
    const rejected = decodeEnvelope(
      bytes,
      registrations({
        themes: { schema: z.object({ mode: z.string(), lightId: z.string(), darkId: z.string() }) }
      }),
      { passphrase: PASSPHRASE }
    )
    expect(rejected.ok).toBe(false)
  })
})
