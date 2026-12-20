import fs from 'node:fs'
import path from 'node:path'

import type { ChromeProfileOption } from '../shared/types'

const MAX_LOCAL_STATE_SIZE = 16 * 1024 * 1024
const MAX_NAME_LENGTH = 60
const DEFAULT_PROFILE = 'Default'
const EXCLUDED_PROFILES = new Set(['System Profile', 'Guest Profile'])
const PROFILE_FOLDER = /^Profile (\d+)$/
const CODE_NOT_FOUND = 'ENOENT'
const CODE_NOT_DIRECTORY = 'ENOTDIR'

export interface ChromeProfile {
  key: string
  name: string
  dir: string
  bookmarksFile: string
  isDefault: boolean
}

export interface ChromeProfileScan {
  exists: boolean
  profiles: ChromeProfile[]
  defaultKey: string | null
}

export interface ChromeLocalState {
  names: Map<string, string>
  lastUsed: string | null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object') {
    return false
  }
  return !Array.isArray(value)
}

function errorCode(error: unknown): string {
  if (error === null || typeof error !== 'object') {
    return ''
  }
  const code = (error as { code?: unknown }).code
  if (typeof code === 'string') {
    return code
  }
  return ''
}

function stringValue(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null
  }
  const trimmed = value.trim()
  if (trimmed.length === 0) {
    return null
  }
  return trimmed.slice(0, MAX_NAME_LENGTH)
}

export function loadChromeLocalState(localStatePath: string): ChromeLocalState {
  const result: ChromeLocalState = { names: new Map(), lastUsed: null }
  let stat: fs.Stats
  try {
    stat = fs.statSync(localStatePath)
  } catch {
    return result
  }
  if (!stat.isFile() || stat.size > MAX_LOCAL_STATE_SIZE) {
    return result
  }
  let json: unknown
  try {
    json = JSON.parse(fs.readFileSync(localStatePath, 'utf8'))
  } catch {
    return result
  }
  if (!isRecord(json)) {
    return result
  }
  const profile = json.profile
  if (!isRecord(profile)) {
    return result
  }
  const lastUsed = profile.last_used
  if (typeof lastUsed === 'string' && lastUsed.length > 0) {
    result.lastUsed = lastUsed
  }
  const cache = profile.info_cache
  if (!isRecord(cache)) {
    return result
  }
  for (const [folder, info] of Object.entries(cache)) {
    if (!isRecord(info)) {
      continue
    }
    if (info.is_ephemeral === true || info.is_omitted_from_profile_list === true) {
      continue
    }
    const name = stringValue(info.name) ?? stringValue(info.shortcut_name) ?? stringValue(info.gaia_name)
    if (name !== null) {
      result.names.set(folder, name)
    }
  }
  return result
}

function isSafeProfileKey(key: string): boolean {
  if (key.length === 0 || key === '.' || key === '..') {
    return false
  }
  if (key.includes('/') || key.includes('\\') || key.includes('..')) {
    return false
  }
  for (let index = 0; index < key.length; index += 1) {
    const code = key.charCodeAt(index)
    if (code < 32 || code === 127) {
      return false
    }
  }
  return !EXCLUDED_PROFILES.has(key)
}

function isRegularFile(file: string): boolean {
  try {
    return fs.statSync(file).isFile()
  } catch {
    return false
  }
}

function profileCandidates(chromeDir: string, known: Iterable<string>): Set<string> {
  const candidates = new Set<string>()
  for (const key of known) {
    if (isSafeProfileKey(key)) {
      candidates.add(key)
    }
  }
  let entries: fs.Dirent[]
  try {
    entries = fs.readdirSync(chromeDir, { withFileTypes: true })
  } catch {
    entries = []
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue
    }
    const name = entry.name
    if (!isSafeProfileKey(name)) {
      continue
    }
    if (name === DEFAULT_PROFILE || PROFILE_FOLDER.test(name)) {
      candidates.add(name)
    }
  }
  return candidates
}

function profileRank(key: string): number {
  if (key === DEFAULT_PROFILE) {
    return 0
  }
  const match = PROFILE_FOLDER.exec(key)
  if (match) {
    return 1
  }
  return 2
}

function compareProfiles(a: string, b: string): number {
  const rankA = profileRank(a)
  const rankB = profileRank(b)
  if (rankA !== rankB) {
    return rankA - rankB
  }
  if (rankA === 1) {
    const numberA = Number(PROFILE_FOLDER.exec(a)?.[1] ?? 0)
    const numberB = Number(PROFILE_FOLDER.exec(b)?.[1] ?? 0)
    if (numberA !== numberB) {
      return numberA - numberB
    }
  }
  return a.localeCompare(b)
}

export function scanChromeProfiles(chromeDir: string): ChromeProfileScan {
  let stat: fs.Stats
  try {
    stat = fs.statSync(chromeDir)
  } catch (error) {
    const code = errorCode(error)
    if (code === CODE_NOT_FOUND || code === CODE_NOT_DIRECTORY) {
      return { exists: false, profiles: [], defaultKey: null }
    }
    return { exists: false, profiles: [], defaultKey: null }
  }
  if (!stat.isDirectory()) {
    return { exists: false, profiles: [], defaultKey: null }
  }
  const localState = loadChromeLocalState(path.join(chromeDir, 'Local State'))
  const keys = [...profileCandidates(chromeDir, localState.names.keys())].sort(compareProfiles)
  const profiles: ChromeProfile[] = []
  for (const key of keys) {
    const dir = path.join(chromeDir, key)
    const bookmarksFile = path.join(dir, 'Bookmarks')
    if (!isRegularFile(bookmarksFile)) {
      continue
    }
    const name = localState.names.get(key) ?? key
    profiles.push({ key, name, dir, bookmarksFile, isDefault: false })
  }
  let defaultKey: string | null = null
  if (localState.lastUsed) {
    for (const profile of profiles) {
      if (profile.key === localState.lastUsed) {
        defaultKey = profile.key
        break
      }
    }
  }
  if (!defaultKey) {
    for (const profile of profiles) {
      if (profile.key === DEFAULT_PROFILE) {
        defaultKey = profile.key
        break
      }
    }
  }
  if (!defaultKey && profiles.length > 0) {
    defaultKey = profiles[0].key
  }
  for (const profile of profiles) {
    profile.isDefault = profile.key === defaultKey
  }
  return { exists: true, profiles, defaultKey }
}

export function chromeProfileOptions(scan: ChromeProfileScan): ChromeProfileOption[] {
  return scan.profiles.map((profile) => ({ key: profile.key, name: profile.name }))
}

export function resolveChromeProfile(scan: ChromeProfileScan, profileKey?: string): ChromeProfile | null {
  if (profileKey) {
    for (const profile of scan.profiles) {
      if (profile.key === profileKey) {
        return profile
      }
    }
    return null
  }
  if (scan.defaultKey) {
    for (const profile of scan.profiles) {
      if (profile.key === scan.defaultKey) {
        return profile
      }
    }
  }
  if (scan.profiles.length > 0) {
    return scan.profiles[0]
  }
  return null
}
