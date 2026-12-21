import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  loadChromeLocalState,
  resolveChromeProfile,
  scanChromeProfiles
} from './chrome-profiles'

const created: string[] = []

function tempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  created.push(dir)
  return dir
}

function readyScan(dir: string) {
  const scan = scanChromeProfiles(dir)
  if (scan.status !== 'ready') {
    throw new Error('expected a ready scan')
  }
  return scan
}

function addProfile(chromeDir: string, key: string): void {
  const dir = path.join(chromeDir, key)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'Bookmarks'), JSON.stringify({ roots: {} }), 'utf8')
}

function writeLocalState(chromeDir: string, data: unknown): void {
  fs.writeFileSync(path.join(chromeDir, 'Local State'), JSON.stringify(data), 'utf8')
}

afterEach(() => {
  for (const dir of created.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('Chrome profiles', () => {
  it('reads names from Local State, trimming, capping and skipping hidden profiles', () => {
    const dir = tempDir('chrome-local-state-')
    const longName = `  ${'x'.repeat(80)}  `
    const file = path.join(dir, 'Local State')
    fs.writeFileSync(
      file,
      JSON.stringify({
        profile: {
          last_used: 'Profile 2',
          info_cache: {
            Default: { name: '  Matteo  ' },
            'Profile 1': { name: longName },
            'Profile 2': { shortcut_name: 'Work' },
            'Profile 3': { gaia_name: 'Account' },
            'Profile 4': { name: 'Hidden', is_ephemeral: true },
            'Profile 5': { name: 'Omitted', is_omitted_from_profile_list: true },
            'Profile 6': { name: '   ' }
          }
        }
      }),
      'utf8'
    )
    const state = loadChromeLocalState(file)
    expect(state.lastUsed).toBe('Profile 2')
    expect(state.names.get('Default')).toBe('Matteo')
    expect(state.names.get('Profile 1')).toBe('x'.repeat(60))
    expect(state.names.get('Profile 2')).toBe('Work')
    expect(state.names.get('Profile 3')).toBe('Account')
    expect(state.names.has('Profile 4')).toBe(false)
    expect(state.names.has('Profile 5')).toBe(false)
    expect(state.names.has('Profile 6')).toBe(false)
    expect(loadChromeLocalState(path.join(dir, 'absent')).names.size).toBe(0)
    fs.writeFileSync(file, '{ broken', 'utf8')
    expect(loadChromeLocalState(file).names.size).toBe(0)
  })

  it('scans profile folders in deterministic order, falling back without Local State', () => {
    const root = tempDir('chrome-scan-')
    expect(scanChromeProfiles(path.join(root, 'absent'))).toEqual({ status: 'missing' })
    const chromeDir = path.join(root, 'Chrome')
    fs.mkdirSync(chromeDir)
    addProfile(chromeDir, 'Profile 10')
    addProfile(chromeDir, 'Profile 2')
    addProfile(chromeDir, 'Profile 1')
    addProfile(chromeDir, 'Default')
    addProfile(chromeDir, 'System Profile')
    addProfile(chromeDir, 'Guest Profile')
    const withoutBookmarks = path.join(chromeDir, 'Profile 3')
    fs.mkdirSync(withoutBookmarks)
    const scan = readyScan(chromeDir)
    expect(scan.profiles.length).toBeGreaterThan(0)
    expect(scan.profiles.map((profile) => profile.key)).toEqual([
      'Default',
      'Profile 1',
      'Profile 2',
      'Profile 10'
    ])
    expect(scan.profiles.map((profile) => profile.name)).toEqual([
      'Default',
      'Profile 1',
      'Profile 2',
      'Profile 10'
    ])
    expect(scan.defaultKey).toBe('Default')
    expect(scan.profiles[0].isDefault).toBe(true)
  })

  it('uses Local State names and last_used as default while rejecting unsafe keys', () => {
    const root = tempDir('chrome-scan-names-')
    const chromeDir = path.join(root, 'Chrome')
    fs.mkdirSync(chromeDir)
    addProfile(chromeDir, 'Default')
    addProfile(chromeDir, 'Profile 1')
    writeLocalState(chromeDir, {
      profile: {
        last_used: 'Profile 1',
        info_cache: {
          Default: { name: 'Personal' },
          'Profile 1': { name: 'Work' },
          '../etc': { name: 'Evil' },
          'a/b': { name: 'Slash' }
        }
      }
    })
    const scan = readyScan(chromeDir)
    expect(scan.profiles.map((profile) => profile.name)).toEqual(['Personal', 'Work'])
    expect(scan.defaultKey).toBe('Profile 1')
    expect(scan.profiles.every((profile) => !profile.key.includes('..'))).toBe(true)
    expect(scan.profiles.every((profile) => !profile.key.includes('/'))).toBe(true)
  })

  it('resolves an explicit profile or falls back to the default', () => {
    const root = tempDir('chrome-resolve-')
    const chromeDir = path.join(root, 'Chrome')
    fs.mkdirSync(chromeDir)
    addProfile(chromeDir, 'Default')
    addProfile(chromeDir, 'Profile 1')
    writeLocalState(chromeDir, {
      profile: { last_used: 'Profile 1', info_cache: { Default: { name: 'A' }, 'Profile 1': { name: 'B' } } }
    })
    const scan = readyScan(chromeDir)
    expect(resolveChromeProfile(scan)?.key).toBe('Profile 1')
    expect(resolveChromeProfile(scan, 'Default')?.key).toBe('Default')
    expect(resolveChromeProfile(scan, 'Missing')).toBeNull()
    expect(resolveChromeProfile({ status: 'missing' })).toBeNull()
  })

  it('reports denied when the Chrome data folder cannot be accessed', () => {
    const spy = vi.spyOn(fs, 'statSync').mockImplementation(() => {
      throw Object.assign(new Error('denied'), { code: 'EACCES' })
    })
    try {
      expect(scanChromeProfiles('/blocked')).toEqual({ status: 'denied' })
    } finally {
      spy.mockRestore()
    }
  })
})
