import fs from 'node:fs'
import path from 'node:path'

import { isDeniedError } from '@/shared/main/fs-errors'

export interface IniProfile {
  path: string
  name: string
  isRelative: boolean
  isDefault: boolean
}

export interface ParsedProfilesIni {
  profiles: IniProfile[]
  installDefaultPath: string | null
}

export interface ZenProfile {
  key: string
  name: string
  dir: string
  sessionFile: string
  modifiedMs: number
  isDefault: boolean
}

export type ZenProfileScan =
  | { status: 'denied' }
  | { status: 'ready'; profiles: ZenProfile[]; defaultKey: string | null }

interface IniSection {
  name: string
  values: Map<string, string>
}

function parseSections(text: string): IniSection[] {
  const sections: IniSection[] = []
  let current: IniSection | null = null
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (line.length === 0 || line.startsWith(';') || line.startsWith('#')) {
      continue
    }
    if (line.startsWith('[') && line.endsWith(']')) {
      current = { name: line.slice(1, -1).trim(), values: new Map<string, string>() }
      sections.push(current)
      continue
    }
    if (!current) {
      continue
    }
    const equals = line.indexOf('=')
    if (equals < 0) {
      continue
    }
    const key = line.slice(0, equals).trim().toLowerCase()
    const value = line.slice(equals + 1).trim()
    current.values.set(key, value)
  }
  return sections
}

export function parseProfilesIni(text: string): ParsedProfilesIni {
  const sections = parseSections(text)
  const profiles: IniProfile[] = []
  let installDefaultPath: string | null = null
  for (const section of sections) {
    const sectionName = section.name.toLowerCase()
    if (sectionName.startsWith('install')) {
      const installDefault = section.values.get('default')
      if (installDefault && !installDefaultPath) {
        installDefaultPath = installDefault
      }
      continue
    }
    const profilePath = section.values.get('path')
    if (!profilePath) {
      continue
    }
    const isRelative = section.values.get('isrelative') !== '0'
    let name = section.values.get('name') ?? ''
    if (name.length === 0) {
      name = profilePath
    }
    const isDefault = section.values.get('default') === '1'
    profiles.push({
      path: profilePath,
      name,
      isRelative,
      isDefault
    })
  }
  return { profiles, installDefaultPath }
}

type FileCheck = 'file' | 'missing' | 'denied'

type SessionFile =
  | { status: 'ready'; file: string }
  | { status: 'missing' }
  | { status: 'denied' }

function checkFile(target: string): FileCheck {
  try {
    if (fs.statSync(target).isFile()) {
      return 'file'
    }
    return 'missing'
  } catch (error) {
    if (isDeniedError(error)) {
      return 'denied'
    }
    return 'missing'
  }
}

function sessionFileFor(dir: string): SessionFile {
  const session = path.join(dir, 'zen-sessions.jsonlz4')
  const sessionCheck = checkFile(session)
  if (sessionCheck === 'file') {
    return { status: 'ready', file: session }
  }
  if (sessionCheck === 'denied') {
    return { status: 'denied' }
  }
  const recovery = path.join(dir, 'sessionstore-backups', 'recovery.jsonlz4')
  const recoveryCheck = checkFile(recovery)
  if (recoveryCheck === 'file') {
    return { status: 'ready', file: recovery }
  }
  if (recoveryCheck === 'denied') {
    return { status: 'denied' }
  }
  return { status: 'missing' }
}

function modificationTime(file: string): number {
  try {
    return fs.statSync(file).mtimeMs
  } catch {
    return 0
  }
}

export function scanZenProfiles(dataDir: string): ZenProfileScan {
  const iniPath = path.join(dataDir, 'profiles.ini')
  const iniCheck = checkFile(iniPath)
  if (iniCheck === 'denied') {
    return { status: 'denied' }
  }
  if (iniCheck === 'missing') {
    return { status: 'ready', profiles: [], defaultKey: null }
  }
  let text: string
  try {
    text = fs.readFileSync(iniPath, 'utf8')
  } catch (error) {
    if (isDeniedError(error)) {
      return { status: 'denied' }
    }
    return { status: 'ready', profiles: [], defaultKey: null }
  }
  const parsed = parseProfilesIni(text)
  const profiles: ZenProfile[] = []
  for (const profile of parsed.profiles) {
    const normalizedPath = profile.path.replace(/[\\/]+/g, path.sep)
    let dir = path.resolve(dataDir, normalizedPath)
    if (!profile.isRelative) {
      dir = path.resolve(normalizedPath)
    }
    const session = sessionFileFor(dir)
    if (session.status === 'denied') {
      return { status: 'denied' }
    }
    if (session.status === 'missing') {
      continue
    }
    const sessionFile = session.file
    const modifiedMs = modificationTime(sessionFile)
    const displayName = profile.name
    profiles.push({
      key: profile.path,
      name: displayName,
      dir,
      sessionFile,
      modifiedMs,
      isDefault: profile.isDefault
    })
  }
  let defaultKey: string | null = null
  if (profiles.length > 0) {
    if (parsed.installDefaultPath) {
      const normalizedInstall = parsed.installDefaultPath.replace(/[\\/]+/g, path.sep)
      const installDir = path.resolve(dataDir, normalizedInstall)
      for (const profile of profiles) {
        if (profile.dir === installDir) {
          defaultKey = profile.key
          break
        }
      }
      if (!defaultKey) {
        const lowerInstallDir = installDir.toLowerCase()
        for (const profile of profiles) {
          if (profile.dir.toLowerCase() === lowerInstallDir) {
            defaultKey = profile.key
            break
          }
        }
      }
    }
    if (!defaultKey) {
      for (const profile of profiles) {
        if (profile.isDefault) {
          defaultKey = profile.key
          break
        }
      }
    }
    if (!defaultKey) {
      let latest = profiles[0]
      for (const profile of profiles) {
        if (profile.modifiedMs > latest.modifiedMs) {
          latest = profile
        }
      }
      defaultKey = latest.key
    }
  }
  return { status: 'ready', profiles, defaultKey }
}

export function resolveZenProfile(scan: ZenProfileScan, profileKey?: string): ZenProfile | null {
  if (scan.status !== 'ready') {
    return null
  }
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
