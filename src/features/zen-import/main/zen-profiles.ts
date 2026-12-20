import fs from 'node:fs'
import path from 'node:path'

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

export interface ZenProfileScan {
  profiles: ZenProfile[]
  defaultKey: string | null
}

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

function isFile(target: string): boolean {
  try {
    return fs.statSync(target).isFile()
  } catch {
    return false
  }
}

function sessionFileFor(dir: string): string | null {
  const session = path.join(dir, 'zen-sessions.jsonlz4')
  if (isFile(session)) {
    return session
  }
  const recovery = path.join(dir, 'sessionstore-backups', 'recovery.jsonlz4')
  if (isFile(recovery)) {
    return recovery
  }
  return null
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
  if (!isFile(iniPath)) {
    return { profiles: [], defaultKey: null }
  }
  let text: string
  try {
    text = fs.readFileSync(iniPath, 'utf8')
  } catch {
    return { profiles: [], defaultKey: null }
  }
  const parsed = parseProfilesIni(text)
  const profiles: ZenProfile[] = []
  for (const profile of parsed.profiles) {
    const normalizedPath = profile.path.replace(/[\\/]+/g, path.sep)
    let dir = path.resolve(dataDir, normalizedPath)
    if (!profile.isRelative) {
      dir = path.resolve(normalizedPath)
    }
    const sessionFile = sessionFileFor(dir)
    if (!sessionFile) {
      continue
    }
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
  return { profiles, defaultKey }
}

export function resolveZenProfile(scan: ZenProfileScan, profileKey?: string): ZenProfile | null {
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
