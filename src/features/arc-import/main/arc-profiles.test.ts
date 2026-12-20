import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import type { ArcSidebar } from './arc-sidebar'
import { listArcProfiles, loadArcProfileNames, resolveArcProfile } from './arc-profiles'

const created: string[] = []

function tempFile(content: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arc-profiles-test-'))
  created.push(dir)
  const file = path.join(dir, 'Local State')
  fs.writeFileSync(file, content, 'utf8')
  return file
}

afterEach(() => {
  for (const dir of created.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

function sidebarWith(profiles: string[]): ArcSidebar {
  return {
    spaces: profiles.map((profile, index) => ({
      title: `Space ${index}`,
      emoji: null,
      icon: null,
      profile,
      pinned: [],
      invalidTabs: 0
    })),
    favoritesByProfile: new Map(),
    favoritesInvalidByProfile: new Map()
  }
}

describe('Arc profiles', () => {
  it('reads names from Local State, trimming and capping them at 60 characters', () => {
    const longName = `  ${'x'.repeat(80)}  `
    const file = tempFile(
      JSON.stringify({
        profile: {
          info_cache: {
            Default: { name: '  Alice  ' },
            'Profile 1': { name: longName },
            'Profile 2': { name: '   ' }
          }
        }
      })
    )
    const names = loadArcProfileNames(file)
    expect(names.get('Default')).toBe('Alice')
    expect(names.get('Profile 1')).toBe('x'.repeat(60))
    expect(names.has('Profile 2')).toBe(false)
  })

  it('falls back to an empty map for a missing or broken Local State', () => {
    expect(loadArcProfileNames('/tmp/does-not-exist-arc/Local State').size).toBe(0)
    expect(loadArcProfileNames(tempFile('{ broken')).size).toBe(0)
    expect(loadArcProfileNames(tempFile(JSON.stringify({ profile: { info_cache: [] } }))).size).toBe(0)
  })

  it('lists profiles in space order, keeps unique keys and resolves the default', () => {
    const names = new Map([
      ['Default', 'Alice'],
      ['Profile 1', 'Work']
    ])
    const sidebar = sidebarWith(['Profile 1', 'Default', 'Profile 1', 'Profile 2'])
    const options = listArcProfiles(sidebar, names)
    expect(options).toEqual([
      { key: 'Profile 1', name: 'Work' },
      { key: 'Default', name: 'Alice' },
      { key: 'Profile 2', name: 'Profile 2' }
    ])
    expect(resolveArcProfile(options)?.key).toBe('Default')
    expect(resolveArcProfile(options, 'Profile 2')?.key).toBe('Profile 2')
    expect(resolveArcProfile(options, 'Missing')).toBeNull()
    const noDefault = options.filter((option) => option.key !== 'Default')
    expect(resolveArcProfile(noDefault)?.key).toBe('Profile 1')
    expect(resolveArcProfile([])).toBeNull()
  })
})
