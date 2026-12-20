import fs from 'node:fs'

import type { ArcProfileOption } from '../shared/types'
import type { ArcSidebar } from './arc-sidebar'

const MAX_FILE_SIZE = 16 * 1024 * 1024
const MAX_NAME_LENGTH = 60
const DEFAULT_PROFILE = 'Default'

function isRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object') {
    return false
  }
  return !Array.isArray(value)
}

export function loadArcProfileNames(localStatePath: string): Map<string, string> {
  const names = new Map<string, string>()
  let stat: fs.Stats
  try {
    stat = fs.statSync(localStatePath)
  } catch {
    return names
  }
  if (!stat.isFile() || stat.size > MAX_FILE_SIZE) {
    return names
  }
  let json: unknown
  try {
    json = JSON.parse(fs.readFileSync(localStatePath, 'utf8'))
  } catch {
    return names
  }
  if (!isRecord(json)) {
    return names
  }
  const profile = json.profile
  if (!isRecord(profile)) {
    return names
  }
  const cache = profile.info_cache
  if (!isRecord(cache)) {
    return names
  }
  for (const [folder, info] of Object.entries(cache)) {
    if (!isRecord(info)) {
      continue
    }
    const raw = info.name
    if (typeof raw !== 'string') {
      continue
    }
    const trimmed = raw.trim()
    if (trimmed.length === 0) {
      continue
    }
    names.set(folder, trimmed.slice(0, MAX_NAME_LENGTH))
  }
  return names
}

export function listArcProfiles(sidebar: ArcSidebar, names: Map<string, string>): ArcProfileOption[] {
  const options: ArcProfileOption[] = []
  const seen = new Set<string>()
  for (const space of sidebar.spaces) {
    if (seen.has(space.profile)) {
      continue
    }
    seen.add(space.profile)
    const name = names.get(space.profile) ?? space.profile
    options.push({ key: space.profile, name })
  }
  return options
}

export function resolveArcProfile(options: ArcProfileOption[], key?: string): ArcProfileOption | null {
  if (key) {
    for (const option of options) {
      if (option.key === key) {
        return option
      }
    }
    return null
  }
  for (const option of options) {
    if (option.key === DEFAULT_PROFILE) {
      return option
    }
  }
  if (options.length > 0) {
    return options[0]
  }
  return null
}
