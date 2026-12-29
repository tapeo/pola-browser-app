import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { verifyManifestText } from '@/features/updater/main/feed'
import {
  assertNewerRelease,
  compareVersions,
  createManifestPayload,
  derivePublicKey,
  openManifest,
  parseLatestReleaseTag,
  parseReleaseNotes
} from './release-manifest.mjs'

const script = path.resolve(__dirname, 'update-manifest.mjs')
const downloadUrl = 'https://github.com/tapeo/pola-browser-app/releases/download/v1.2.0'

function asset(name: string, digit: string): { name: string; sha256: string; size: number } {
  return { name, sha256: digit.repeat(64), size: 10 }
}

describe('release manifest', () => {
  let dir: string

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-release-'))
  })

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true })
  })

  function createKey(name: string): string {
    const out = path.join(dir, name)
    spawnSync(process.execPath, [script, 'keygen', '--out', out])
    return path.join(out, 'update-private.pem')
  }

  it('signs a manifest for all platforms that the app accepts', () => {
    const key = createKey('vendor')
    const payload = createManifestPayload({
      version: '1.2.0',
      buildVersion: 1020,
      releasedAt: '2026-12-28T10:00:00.000Z',
      notes: ['Windows version'],
      downloadUrl,
      zip: asset('Pola-1.2.0-arm64-mac.zip', 'a'),
      dmg: asset('Pola-1.2.0-arm64.dmg', 'b'),
      windows: asset('Pola-1.2.0-x64-Setup.exe', 'c'),
      deb: asset('Pola-1.2.0-x64.deb', 'd'),
      rpm: asset('Pola-1.2.0-x64.rpm', 'e'),
      appImage: asset('Pola-x64.AppImage', 'f')
    })
    const input = path.join(dir, 'payload.json')
    const out = path.join(dir, 'latest.json')
    fs.writeFileSync(input, JSON.stringify(payload))
    const signed = spawnSync(process.execPath, [script, 'sign', '--input', input, '--key', key, '--out', out])
    expect(signed.status).toBe(0)

    const text = fs.readFileSync(out, 'utf8')
    const manifest = verifyManifestText(text, derivePublicKey(key))
    expect(manifest.minMacOS).toBe('13.0')
    expect(manifest.minWindows).toBe('10.0.19041')
    expect(manifest.minLinux).toBe('5.15')
    expect(manifest.downloadPageUrl).toBe('https://polabrowser.com/download')
    expect(openManifest(text, derivePublicKey(key))).toMatchObject({
      version: '1.2.0',
      buildVersion: 1020,
      artifact: { url: `${downloadUrl}/Pola-1.2.0-arm64-mac.zip`, sha256: 'a'.repeat(64), size: 10 },
      windows: { url: `${downloadUrl}/Pola-1.2.0-x64-Setup.exe`, sha256: 'c'.repeat(64), size: 10 },
      linux: { url: `${downloadUrl}/Pola-1.2.0-x64.deb`, sha256: 'd'.repeat(64), size: 10 },
      linuxRpm: { url: `${downloadUrl}/Pola-1.2.0-x64.rpm`, sha256: 'e'.repeat(64), size: 10 },
      linuxAppImage: { url: `${downloadUrl}/Pola-x64.AppImage`, sha256: 'f'.repeat(64), size: 10 }
    })
    expect(() => openManifest(text, derivePublicKey(createKey('other')))).toThrow('did not sign the published manifest')
  })

  it('accepts only a newer version with a newer build', () => {
    const published = { version: '1.9.0', buildVersion: 1019 }
    expect(compareVersions('1.10.0', '1.9.9')).toBe(1)
    expect(() => assertNewerRelease({ version: '1.10.0', buildVersion: 1020 }, published)).not.toThrow()
    expect(() => assertNewerRelease({ version: '1.9.0', buildVersion: 1020 }, published)).toThrow('package.json')
    expect(() => assertNewerRelease({ version: '1.10.0', buildVersion: 1019 }, published)).toThrow('buildVersion')
  })

  it('reads the latest release tag from the releases Atom feed even when it is a pre-release', () => {
    const xml = '<feed><entry><link href="https://github.com/tapeo/pola-browser-app/releases/tag/v1.0.4"/></entry></feed>'
    expect(parseLatestReleaseTag(xml)).toBe('v1.0.4')
    expect(parseLatestReleaseTag('<feed></feed>')).toBeNull()
  })

  it('reads the notes shown in the app from the list items', () => {
    const notes = parseReleaseNotes('Intro\n\n- First\r\n- Second\n')
    expect(notes).toEqual({
      body: 'Intro\n\n- First\r\n- Second',
      items: ['First', 'Second'],
      summary: 'Intro',
      groups: [],
      limits: []
    })
    expect(() => parseReleaseNotes('No list')).toThrow('release notes')
  })

  it('reads grouped notes and keeps the known limits out of the app notes', () => {
    const notes = parseReleaseNotes(
      'Pola 1.11.0 adds tabs.\n\n## Tabs\n- Tabs at the top\n\n## Known limits\n- Windows is unsigned\n'
    )
    expect(notes.summary).toBe('Pola 1.11.0 adds tabs.')
    expect(notes.items).toEqual(['Tabs at the top'])
    expect(notes.groups).toEqual([{ title: 'Tabs', items: ['Tabs at the top'] }])
    expect(notes.limits).toEqual(['Windows is unsigned'])
  })
})
