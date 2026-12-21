import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import type { PolaPlatform } from '@/shared/common/platform'
import type { Settings } from '@/shared/common/types'
import type { SliceRegistration } from '@/shared/main/store'
import {
  ENCRYPTION_VERSION,
  MAX_COMPRESSED_BYTES,
  MAX_UNCOMPRESSED_BYTES,
  SYNC_CONTAINER_VERSION,
  SYNC_FORMAT,
  SYNC_FORMAT_VERSION,
  encryptedEnvelopeSchema,
  syncEnvelopeSchema
} from '../shared/schema'
import {
  exportSettings,
  isValidThemeFile,
  MAX_KEYBINDINGS_BYTES,
  MAX_THEME_FILE_BYTES,
  MAX_THEME_FILES,
  sanitizeFiles,
  SYNCED_SLICES,
  isSyncedSlice,
  syncsKeybindingsFile
} from '../shared/scope'
import type { RemoteSliceData, SyncConflictCounts, SyncEnvelope, SyncFiles, SyncSliceEntry } from '../shared/types'
import { decryptPayload, encryptPayload } from './encryption'

export function contentHash(slices: Record<string, SyncSliceEntry>, files: SyncFiles): string {
  return createHash('sha256').update(JSON.stringify({ slices, files })).digest('hex')
}

export function readSyncedFiles(dir: string, platform: PolaPlatform = 'darwin'): SyncFiles {
  const themes: Record<string, string> = {}
  const themesDir = path.join(dir, 'themes')
  try {
    const names = fs
      .readdirSync(themesDir)
      .filter((name) => name.endsWith('.json') && !name.startsWith('.') && name !== 'theme.schema.json')
      .sort()
      .slice(0, MAX_THEME_FILES)
    for (const name of names) {
      const filePath = path.join(themesDir, name)
      const stat = fs.statSync(filePath)
      if (!stat.isFile() || stat.size > MAX_THEME_FILE_BYTES) {
        continue
      }
      const text = fs.readFileSync(filePath, 'utf8')
      if (isValidThemeFile(name, text)) {
        themes[name] = text
      }
    }
  } catch {}
  let keybindings: string | null = null
  if (syncsKeybindingsFile(platform)) {
    try {
      const filePath = path.join(dir, 'keybindings.json')
      const stat = fs.statSync(filePath)
      if (stat.isFile() && stat.size <= MAX_KEYBINDINGS_BYTES) {
        keybindings = fs.readFileSync(filePath, 'utf8')
      }
    } catch {}
  }
  return sanitizeFiles({ themes, keybindings })
}

export function buildLocalEnvelope(options: {
  dir: string
  listSlices: () => SliceRegistration[]
  readSlice: (name: string) => { version: number; data: unknown } | undefined
  deviceId: string
  deviceName: string
  appVersion: string
  now: number
  platform?: PolaPlatform
}): SyncEnvelope {
  const slices: Record<string, SyncSliceEntry> = {}
  for (const name of SYNCED_SLICES) {
    const current = options.readSlice(name)
    if (!current) {
      continue
    }
    let data = current.data
    if (name === 'settings') {
      data = exportSettings(current.data as Settings)
    }
    slices[name] = { v: current.version, data }
  }
  const files = readSyncedFiles(options.dir, options.platform ?? 'darwin')
  return {
    format: SYNC_FORMAT,
    formatVersion: SYNC_FORMAT_VERSION,
    generatedAt: new Date(options.now).toISOString(),
    deviceId: options.deviceId,
    deviceName: options.deviceName,
    appVersion: options.appVersion,
    contentHash: contentHash(slices, files),
    slices,
    files
  }
}

export function encodeEnvelope(envelope: SyncEnvelope, passphrase: string): Buffer {
  const compressed = zlib.gzipSync(Buffer.from(JSON.stringify(envelope), 'utf8'))
  const container = encryptPayload(compressed, passphrase)
  return zlib.gzipSync(Buffer.from(JSON.stringify(container), 'utf8'))
}

export type DecodeFailureCode = 'unreadable' | 'newer' | 'wrongPassphrase' | 'passphraseRequired'

export type DecodeResult =
  | { ok: true; envelope: SyncEnvelope; data: RemoteSliceData; counts: SyncConflictCounts; legacy: boolean }
  | { ok: false; code: DecodeFailureCode; error: string }

export interface DecodeOptions {
  passphrase?: string | null
}

function decodeFailure(code: DecodeFailureCode, error: string): DecodeResult {
  return { ok: false, code, error }
}

function validateEnvelope(
  parsed: unknown,
  registrations: SliceRegistration[],
  legacy: boolean
): DecodeResult {
  if (!parsed || typeof parsed !== 'object') {
    return decodeFailure('unreadable', 'payload is not an object')
  }
  const candidate = parsed as Record<string, unknown>
  if (candidate.format !== SYNC_FORMAT) {
    return decodeFailure('unreadable', 'payload has an unknown format')
  }
  if (typeof candidate.formatVersion === 'number' && candidate.formatVersion > SYNC_FORMAT_VERSION) {
    return decodeFailure('newer', `format version ${candidate.formatVersion} is newer`)
  }
  const result = syncEnvelopeSchema.safeParse(parsed)
  if (!result.success) {
    return decodeFailure('unreadable', 'payload envelope is invalid')
  }
  const envelope = result.data as unknown as SyncEnvelope
  if (contentHash(envelope.slices, envelope.files) !== envelope.contentHash) {
    return decodeFailure('unreadable', 'payload hash does not match')
  }
  for (const name of Object.keys(envelope.slices)) {
    if (!isSyncedSlice(name)) {
      return decodeFailure('newer', `payload has unknown slice ${name}`)
    }
  }
  const regs = new Map(registrations.map((registration) => [registration.name, registration]))
  const data: Record<string, unknown> = {}
  for (const name of SYNCED_SLICES) {
    const entry = envelope.slices[name]
    if (!entry) {
      return decodeFailure('unreadable', `payload is missing slice ${name}`)
    }
    const reg = regs.get(name)
    if (!reg) {
      return decodeFailure('newer', `slice ${name} is not registered in this build`)
    }
    if (entry.v > reg.version) {
      return decodeFailure('newer', `slice ${name} version ${entry.v} is newer than ${reg.version}`)
    }
    let candidateData: unknown = entry.data
    if (entry.v !== reg.version && reg.migrate) {
      try {
        candidateData = reg.migrate(entry.v, candidateData)
      } catch {
        return decodeFailure('unreadable', `slice ${name} migration failed`)
      }
    }
    const checked = reg.schema.safeParse(candidateData)
    if (!checked.success) {
      return decodeFailure('unreadable', `slice ${name} does not match its schema`)
    }
    data[name] = checked.data
  }
  const typed = data as unknown as RemoteSliceData
  const counts: SyncConflictCounts = {
    spaces: typed.spaces.spaces.length,
    tabs: Object.keys(typed.tabs.tabs).length,
    profiles: typed.profiles.profiles.length
  }
  return { ok: true, envelope, data: typed, counts, legacy }
}

function decodeEncryptedCandidate(
  candidate: Record<string, unknown>,
  registrations: SliceRegistration[],
  passphrase: string | null
): DecodeResult {
  const encryption = candidate.encryption as Record<string, unknown> | undefined
  if (
    encryption &&
    typeof encryption.version === 'number' &&
    encryption.version > ENCRYPTION_VERSION
  ) {
    return decodeFailure('newer', `encryption version ${encryption.version} is newer`)
  }
  const checked = encryptedEnvelopeSchema.safeParse(candidate)
  if (!checked.success) {
    return decodeFailure('unreadable', 'encrypted payload envelope is invalid')
  }
  if (!passphrase) {
    return decodeFailure('passphraseRequired', 'passphrase is required to read this payload')
  }
  const decrypted = decryptPayload(checked.data, passphrase)
  if (!decrypted.ok) {
    return decodeFailure('wrongPassphrase', 'passphrase does not decrypt the payload')
  }
  let compressed: Buffer
  try {
    compressed = zlib.gunzipSync(decrypted.plaintext, { maxOutputLength: MAX_UNCOMPRESSED_BYTES })
  } catch {
    return decodeFailure('unreadable', 'encrypted payload could not be decompressed')
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(compressed.toString('utf8'))
  } catch {
    return decodeFailure('unreadable', 'decrypted payload is not valid JSON')
  }
  return validateEnvelope(parsed, registrations, false)
}

export function decodeEnvelope(
  bytes: Buffer,
  registrations: SliceRegistration[],
  options?: DecodeOptions
): DecodeResult {
  if (bytes.length > MAX_COMPRESSED_BYTES) {
    return decodeFailure('unreadable', 'compressed payload is larger than 5 MB')
  }
  if (bytes.length < 2 || bytes[0] !== 0x1f || bytes[1] !== 0x8b) {
    return decodeFailure('unreadable', 'payload is not gzip')
  }
  let raw: Buffer
  try {
    raw = zlib.gunzipSync(bytes, { maxOutputLength: MAX_UNCOMPRESSED_BYTES })
  } catch {
    return decodeFailure('unreadable', 'gzip decompression failed or exceeded 20 MB')
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw.toString('utf8'))
  } catch {
    return decodeFailure('unreadable', 'payload is not valid JSON')
  }
  if (!parsed || typeof parsed !== 'object') {
    return decodeFailure('unreadable', 'payload is not an object')
  }
  const candidate = parsed as Record<string, unknown>
  if (candidate.format !== SYNC_FORMAT) {
    return decodeFailure('unreadable', 'payload has an unknown format')
  }
  if (typeof candidate.formatVersion === 'number' && candidate.formatVersion > SYNC_CONTAINER_VERSION) {
    return decodeFailure('newer', `format version ${candidate.formatVersion} is newer`)
  }
  if (candidate.formatVersion === SYNC_CONTAINER_VERSION) {
    const passphrase = options?.passphrase ?? null
    return decodeEncryptedCandidate(candidate, registrations, passphrase)
  }
  return validateEnvelope(parsed, registrations, true)
}
