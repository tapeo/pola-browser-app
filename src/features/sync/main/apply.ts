import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import type { PolaPlatform } from '@/shared/common/platform'
import { writeFileAtomicSync } from '@/shared/main/fs-atomic'
import type { SliceRegistration } from '@/shared/main/store'
import { syncFilesSchema } from '../shared/schema'
import { SYNCED_SLICES, isValidThemeFile, syncsKeybindingsFile } from '../shared/scope'
import { syncTextsFor } from '../shared/texts'
import { mainLocale } from '@/shared/main/i18n'
import { readSyncedFiles } from './payload'
import type { RemoteSliceData, SyncEnvelope, SyncFiles } from '../shared/types'

export const PENDING_FILE = 'state.pending-sync.json'
export const PRE_SYNC_BACKUP = 'state.pre-sync.json'
export const PRE_SYNC_THEMES_DIR = 'themes.pre-sync'

const pendingSchema = z.object({
  version: z.literal(1),
  slices: z.record(z.string(), z.object({ v: z.number().int().min(1), data: z.unknown() })),
  files: syncFilesSchema,
  remoteModifiedAt: z.number().nullable(),
  remoteHash: z.string().nullable()
})

function removeIfExists(filePath: string): void {
  try {
    fs.rmSync(filePath, { force: true })
  } catch {
    // nothing to clean up
  }
}

function setAsideAbsentThemes(dir: string, incoming: Record<string, string>, platform: PolaPlatform): void {
  const backupDir = path.join(dir, PRE_SYNC_THEMES_DIR)
  const local = Object.keys(readSyncedFiles(dir, platform).themes)
  for (const name of local.filter((item) => !Object.hasOwn(incoming, item))) {
    try {
      fs.mkdirSync(backupDir, { recursive: true })
      fs.renameSync(path.join(dir, 'themes', name), path.join(backupDir, name))
    } catch (error) {
      console.error('[pola] could not set aside a local theme', error)
    }
  }
}

export interface StageInput {
  envelope: SyncEnvelope
  repaired: RemoteSliceData
  files: SyncFiles
  registrations: SliceRegistration[]
  remoteModifiedAt: number | null
  remoteHash: string | null
}

export function stagePending(dir: string, input: StageInput): void {
  const slices: Record<string, { v: number; data: unknown }> = {}
  for (const name of SYNCED_SLICES) {
    const reg = input.registrations.find((registration) => registration.name === name)
    if (!reg) {
      throw new Error(`Slice ${name} is not registered`)
    }
    slices[name] = {
      v: reg.version,
      data: (input.repaired as unknown as Record<string, unknown>)[name]
    }
  }
  const payload = {
    version: 1,
    slices,
    files: input.files,
    remoteModifiedAt: input.remoteModifiedAt,
    remoteHash: input.remoteHash
  }
  writeFileAtomicSync(path.join(dir, PENDING_FILE), JSON.stringify(payload))
}

export type ApplyResult =
  | { status: 'none' }
  | { status: 'applied'; remoteModifiedAt: number | null; remoteHash: string | null }
  | { status: 'error'; message: string }

export function applyPending(
  dir: string,
  registrations: SliceRegistration[],
  platform: PolaPlatform = 'darwin'
): ApplyResult {
  const texts = syncTextsFor(platform, mainLocale())
  const pendingPath = path.join(dir, PENDING_FILE)
  if (!fs.existsSync(pendingPath)) {
    return { status: 'none' }
  }
  let raw: unknown
  try {
    raw = JSON.parse(fs.readFileSync(pendingPath, 'utf8'))
  } catch {
    removeIfExists(pendingPath)
    return { status: 'error', message: texts.errors.unreadable }
  }
  const parsed = pendingSchema.safeParse(raw)
  if (!parsed.success) {
    removeIfExists(pendingPath)
    return { status: 'error', message: texts.errors.unreadable }
  }
  const regs = new Map(registrations.map((registration) => [registration.name, registration]))
  const slices: Record<string, { v: number; data: unknown }> = {}
  for (const name of SYNCED_SLICES) {
    const entry = parsed.data.slices[name]
    if (!entry) {
      removeIfExists(pendingPath)
      return { status: 'error', message: texts.errors.unreadable }
    }
    const reg = regs.get(name)
    if (!reg) {
      removeIfExists(pendingPath)
      return { status: 'error', message: texts.errors.newerVersion }
    }
    if (entry.v > reg.version) {
      removeIfExists(pendingPath)
      return { status: 'error', message: texts.errors.newerVersion }
    }
    let candidate: unknown = entry.data
    if (entry.v !== reg.version && reg.migrate) {
      try {
        candidate = reg.migrate(entry.v, candidate)
      } catch {
        removeIfExists(pendingPath)
        return { status: 'error', message: texts.errors.unreadable }
      }
    }
    const checked = reg.schema.safeParse(candidate)
    if (!checked.success) {
      removeIfExists(pendingPath)
      return { status: 'error', message: texts.errors.unreadable }
    }
    slices[name] = { v: reg.version, data: checked.data }
  }

  const statePath = path.join(dir, 'state.json')
  if (fs.existsSync(statePath)) {
    try {
      fs.copyFileSync(statePath, path.join(dir, PRE_SYNC_BACKUP))
    } catch {
      // keep going: backup is best effort
    }
  }
  writeFileAtomicSync(statePath, JSON.stringify({ version: 1, slices }))

  const themesDir = path.join(dir, 'themes')
  try {
    fs.mkdirSync(themesDir, { recursive: true })
  } catch {
    // themes folder could not be created
  }
  setAsideAbsentThemes(dir, parsed.data.files.themes, platform)
  for (const [name, text] of Object.entries(parsed.data.files.themes)) {
    if (!isValidThemeFile(name, text)) {
      continue
    }
    try {
      writeFileAtomicSync(path.join(themesDir, name), text)
    } catch {
      // ignore a single failed theme file
    }
  }
  if (syncsKeybindingsFile(platform) && parsed.data.files.keybindings !== null) {
    try {
      writeFileAtomicSync(path.join(dir, 'keybindings.json'), parsed.data.files.keybindings)
    } catch {
      // keybindings rewrite failed, keep local file
    }
  }
  removeIfExists(pendingPath)
  return {
    status: 'applied',
    remoteModifiedAt: parsed.data.remoteModifiedAt,
    remoteHash: parsed.data.remoteHash
  }
}
