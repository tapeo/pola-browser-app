import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { describe, expect, it, vi } from 'vitest'

import { parseProfilesIni, resolveZenProfile, scanZenProfiles } from './zen-profiles'

const INI = `[Install6ED35B3CA1B5D3AF]
Default=Profiles/release
Locked=1

[Profile1]
Name=Old profile
IsRelative=1
Path=Profiles/old
Default=1

[Profile0]
Name=Current
IsRelative=1
Path=Profiles/release

[General]
StartWithLastProfile=1
Version=2
`

function readyScan(dir: string) {
  const found = scanZenProfiles(dir)
  if (found.status !== 'ready') {
    throw new Error('expected a ready scan')
  }
  return found
}

function makeDataDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'pola-zen-profiles-'))
}

function touch(file: string, content: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, content, 'utf8')
}

describe('profiles.ini parsing', () => {
  it('reads profile paths, names, flags and the install default', () => {
    const parsed = parseProfilesIni(INI)
    expect(parsed.installDefaultPath).toBe('Profiles/release')
    expect(parsed.profiles).toEqual([
      { path: 'Profiles/old', name: 'Old profile', isRelative: true, isDefault: true },
      { path: 'Profiles/release', name: 'Current', isRelative: true, isDefault: false }
    ])
  })

  it('keeps known keys tolerant of casing, comments and unknown sections', () => {
    const parsed = parseProfilesIni('[profile0]\npath=/abs/z\nname=Z\nIsRelative=0\nOther=x\n[General]\nVersion=2\n')
    expect(parsed.profiles).toEqual([{ path: '/abs/z', name: 'Z', isRelative: false, isDefault: false }])
    expect(parsed.installDefaultPath).toBeNull()
  })
})

describe('zen profile scan', () => {
  it('lists eligible profiles and prefers the install default', () => {
    const dir = makeDataDir()
    try {
      touch(path.join(dir, 'profiles.ini'), INI)
      touch(path.join(dir, 'Profiles', 'old', 'zen-sessions.jsonlz4'), 'old')
      touch(path.join(dir, 'Profiles', 'release', 'zen-sessions.jsonlz4'), 'release')
      touch(path.join(dir, 'Profiles', 'empty', 'prefs.js'), '')
      const found = readyScan(dir)
      expect(found.profiles.map((profile) => profile.key)).toEqual(['Profiles/old', 'Profiles/release'])
      expect(found.defaultKey).toBe('Profiles/release')
      expect(resolveZenProfile(found)?.key).toBe('Profiles/release')
      expect(resolveZenProfile(found, 'Profiles/old')?.key).toBe('Profiles/old')
      expect(resolveZenProfile(found, 'Profiles/missing')).toBeNull()
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('falls back to recovery.jsonlz4 and to the most recent session', () => {
    const dir = makeDataDir()
    try {
      const ini = `[Profile0]\nName=One\nIsRelative=1\nPath=a\n[Profile1]\nName=Two\nIsRelative=1\nPath=b\n`
      touch(path.join(dir, 'profiles.ini'), ini)
      touch(path.join(dir, 'a', 'sessionstore-backups', 'recovery.jsonlz4'), 'a')
      touch(path.join(dir, 'b', 'zen-sessions.jsonlz4'), 'b')
      const first = path.join(dir, 'a', 'sessionstore-backups', 'recovery.jsonlz4')
      const past = new Date(Date.now() - 60000)
      fs.utimesSync(first, past, past)
      const found = readyScan(dir)
      expect(found.profiles.length).toBe(2)
      expect(found.profiles[0].sessionFile.endsWith('recovery.jsonlz4')).toBe(true)
      expect(found.defaultKey).toBe('b')
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('uses Default=1 when no install default is present and returns empty when data is missing', () => {
    const dir = makeDataDir()
    try {
      const ini = `[Profile0]\nName=One\nIsRelative=1\nPath=a\nDefault=1\n[Profile1]\nName=Two\nIsRelative=1\nPath=b\n`
      touch(path.join(dir, 'profiles.ini'), ini)
      touch(path.join(dir, 'a', 'zen-sessions.jsonlz4'), 'a')
      touch(path.join(dir, 'b', 'zen-sessions.jsonlz4'), 'b')
      expect(readyScan(dir).defaultKey).toBe('a')
      expect(scanZenProfiles(path.join(dir, 'missing'))).toEqual({ status: 'ready', profiles: [], defaultKey: null })
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('normalizes Windows backslash paths and matches install default case-insensitively', () => {
    const dir = makeDataDir()
    try {
      const ini = [
        '[Install308046B0AF4A39CB]',
        'Default=Profiles\\RELEASE',
        '[Profile0]',
        'Name=Work',
        'IsRelative=1',
        'Path=Profiles\\release',
        '[Profile1]',
        'Name=Other',
        'IsRelative=1',
        'Path=Profiles\\other'
      ].join('\r\n')
      touch(path.join(dir, 'profiles.ini'), ini)
      touch(path.join(dir, 'Profiles', 'release', 'zen-sessions.jsonlz4'), 'release')
      touch(path.join(dir, 'Profiles', 'other', 'zen-sessions.jsonlz4'), 'other')
      const found = readyScan(dir)
      expect(found.profiles.map((profile) => profile.name)).toEqual(['Work', 'Other'])
      expect(found.defaultKey).toBe('Profiles\\release')
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('reports denied when profiles.ini cannot be read', () => {
    const spy = vi.spyOn(fs, 'statSync').mockImplementation(() => {
      throw Object.assign(new Error('denied'), { code: 'EPERM' })
    })
    try {
      expect(scanZenProfiles('/blocked')).toEqual({ status: 'denied' })
    } finally {
      spy.mockRestore()
    }
  })
})
