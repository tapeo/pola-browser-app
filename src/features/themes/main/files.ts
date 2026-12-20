import fs from 'node:fs'
import path from 'node:path'

import { MAX_FILE_BYTES, MAX_THEME_FILES } from './tokens'

export interface ThemeFileEntry {
  fileName: string
  text: string | null
  error: string | null
}

export interface ThemeScan {
  signature: string
  files: ThemeFileEntry[]
}

interface ListedThemeFile {
  fileName: string
  stat: fs.Stats
}

export const SCHEMA_FILE_NAME = 'theme.schema.json'
export const GUIDE_FILE_NAME = 'design.md'
const WATCH_DEBOUNCE_MS = 200
const WATCH_POLL_MS = 1000

function isThemeFileName(fileName: string): boolean {
  if (!fileName.endsWith('.json')) {
    return false
  }
  if (fileName.startsWith('.')) {
    return false
  }
  if (fileName === SCHEMA_FILE_NAME) {
    return false
  }
  return true
}

function listThemeFiles(dir: string): ListedThemeFile[] {
  let names: string[] = []
  try {
    names = fs.readdirSync(dir)
  } catch {
    return []
  }
  const themeNames = names.filter(isThemeFileName).sort().slice(0, MAX_THEME_FILES)
  const result: ListedThemeFile[] = []
  for (const fileName of themeNames) {
    try {
      const stat = fs.statSync(path.join(dir, fileName))
      if (stat.isFile()) {
        result.push({ fileName, stat })
      }
    } catch {
      continue
    }
  }
  return result
}

function signatureFrom(files: ListedThemeFile[]): string {
  const parts: string[] = []
  for (const file of files) {
    parts.push(`${file.fileName}:${file.stat.mtimeMs}:${file.stat.size}`)
  }
  return parts.join('|')
}

function computeSignature(dir: string): string {
  return signatureFrom(listThemeFiles(dir))
}

export function scanThemes(dir: string): ThemeScan {
  const listed = listThemeFiles(dir)
  const files: ThemeFileEntry[] = []
  for (const file of listed) {
    const filePath = path.join(dir, file.fileName)
    if (file.stat.size > MAX_FILE_BYTES) {
      files.push({ fileName: file.fileName, text: null, error: 'file is larger than 256 KiB' })
      continue
    }
    let text: string | null = null
    let error: string | null = null
    try {
      text = fs.readFileSync(filePath, 'utf8')
    } catch {
      error = 'file could not be read'
    }
    files.push({ fileName: file.fileName, text, error })
  }
  return { signature: signatureFrom(listed), files }
}

export function ensureThemesDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true })
}

export function writeFileIfChanged(dir: string, fileName: string, text: string): void {
  const target = path.join(dir, fileName)
  try {
    if (fs.readFileSync(target, 'utf8') === text) {
      return
    }
  } catch {
  }
  const temp = `${target}.tmp`
  fs.writeFileSync(temp, text, 'utf8')
  fs.renameSync(temp, target)
}

export function uniqueUserThemeId(id: string, fileName: string, reservedIds: Set<string>): string {
  if (!reservedIds.has(id)) {
    return id
  }
  return `file:${fileName}`
}

export function countThemeFiles(dir: string): number {
  return listThemeFiles(dir).length
}

export function uniqueFileName(dir: string, base: string, reservedIds?: Set<string>): string {
  let baseName = base
  if (baseName.length > 40) {
    baseName = baseName.slice(0, 40)
  }
  let candidateBase = baseName
  let counter = 2
  let taken = isFileNameTaken(dir, candidateBase, reservedIds)
  while (taken) {
    candidateBase = `${baseName}-${counter}`
    counter += 1
    taken = isFileNameTaken(dir, candidateBase, reservedIds)
  }
  return `${candidateBase}.json`
}

function isFileNameTaken(dir: string, candidateBase: string, reservedIds?: Set<string>): boolean {
  if (fs.existsSync(path.join(dir, `${candidateBase}.json`))) {
    return true
  }
  if (reservedIds && reservedIds.has(candidateBase)) {
    return true
  }
  return false
}

export function watchThemesDir(dir: string, onChange: () => void): () => void {
  let stopped = false
  let debounce: ReturnType<typeof setTimeout> | null = null
  let poll: ReturnType<typeof setInterval> | null = null
  let watcher: fs.FSWatcher | null = null
  let lastSignature = computeSignature(dir)
  const notifyIfChanged = () => {
    const next = computeSignature(dir)
    if (next === lastSignature) {
      return
    }
    lastSignature = next
    onChange()
  }
  const schedule = () => {
    if (stopped) {
      return
    }
    if (debounce) {
      clearTimeout(debounce)
    }
    debounce = setTimeout(() => {
      debounce = null
      if (stopped) {
        return
      }
      notifyIfChanged()
    }, WATCH_DEBOUNCE_MS)
  }
  const startPolling = () => {
    if (poll) {
      return
    }
    poll = setInterval(notifyIfChanged, WATCH_POLL_MS)
  }
  try {
    watcher = fs.watch(dir, schedule)
    watcher.on('error', () => {
      if (watcher) {
        watcher.close()
        watcher = null
      }
      startPolling()
    })
  } catch {
    startPolling()
  }
  return () => {
    stopped = true
    if (debounce) {
      clearTimeout(debounce)
    }
    if (watcher) {
      watcher.close()
    }
    if (poll) {
      clearInterval(poll)
    }
  }
}
