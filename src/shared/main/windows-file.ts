import fs from 'node:fs'
import path from 'node:path'
import { writeFileAtomicSync } from './fs-atomic'

export interface SavedWindowRecord {
  slot: string
  open: boolean
  bounds?: { x: number; y: number; width: number; height: number }
  maximized?: boolean
  fullScreen?: boolean
  tabs?: unknown
  spaces?: unknown
  activeSpaceId?: string
  panel?: unknown
}

interface WindowsFileData {
  version: 1
  windows: Record<string, SavedWindowRecord>
  lastClosed?: SavedWindowRecord | null
}

let filePath: string | null = null
let data: WindowsFileData = { version: 1, windows: {}, lastClosed: null }
let saveTimer: ReturnType<typeof setTimeout> | null = null
let dirty = false

export function initWindowsFile(dir: string): void {
  if (filePath) {
    return
  }
  filePath = path.join(dir, 'windows.json')
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<WindowsFileData>
      if (parsed && typeof parsed === 'object' && parsed.windows && typeof parsed.windows === 'object') {
        data = {
          version: 1,
          windows: parsed.windows as Record<string, SavedWindowRecord>,
          lastClosed: parsed.lastClosed ?? null
        }
      }
    }
  } catch {
    data = { version: 1, windows: {}, lastClosed: null }
  }
}

function persistNow(): void {
  if (!filePath) {
    return
  }
  dirty = false
  try {
    writeFileAtomicSync(filePath, JSON.stringify(data))
  } catch (error) {
    console.error('[pola] failed to save windows.json', error)
  }
}

function schedulePersist(): void {
  dirty = true
  if (saveTimer) {
    clearTimeout(saveTimer)
  }
  saveTimer = setTimeout(() => {
    saveTimer = null
    if (dirty) {
      persistNow()
    }
  }, 250)
}

export function flushWindowsFile(): void {
  if (saveTimer) {
    clearTimeout(saveTimer)
    saveTimer = null
  }
  if (dirty) {
    persistNow()
  }
}

export function getSavedWindow(slot: string): SavedWindowRecord | null {
  return data.windows[slot] ?? null
}

export function getRestorableWindowSlots(): string[] {
  return Object.values(data.windows)
    .filter((record) => record.slot !== 'main' && record.open)
    .map((record) => record.slot)
}

export function saveWindowRecord(slot: string, patch: Partial<SavedWindowRecord>): void {
  const current = data.windows[slot] ?? { slot, open: true }
  data.windows[slot] = { ...current, ...patch, slot }
  schedulePersist()
}

export function removeWindowRecord(slot: string, keepAsLastClosed = true): void {
  const record = data.windows[slot]
  if (!record) {
    return
  }
  if (keepAsLastClosed && slot !== 'main') {
    data.lastClosed = { ...record, open: false }
  }
  delete data.windows[slot]
  schedulePersist()
}

export function markAllOpenSlotsClosed(): void {
  for (const record of Object.values(data.windows)) {
    record.open = false
  }
  schedulePersist()
}

export function getLastClosedWindow(): SavedWindowRecord | null {
  return data.lastClosed ?? null
}

export function clearLastClosedWindow(): void {
  data.lastClosed = null
  schedulePersist()
}

export function listWindowSlots(): string[] {
  return Object.keys(data.windows)
}
