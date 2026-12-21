import { describe, expect, it } from 'vitest'
import {
  compareDottedVersions,
  compareSemver,
  envelopeSchema,
  isInRollout,
  isMinOsCompatible,
  isNewerVersion,
  manifestSchema,
  requiredMinOs
} from './manifest'

function payload(overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: 1,
    channel: 'stable',
    version: '1.0.2',
    buildVersion: 1012,
    releasedAt: '2026-12-28T10:00:00Z',
    minMacOS: '13.0',
    rolloutPercent: 100,
    notes: ['Notice when a new version is available'],
    notesUrl: 'https://polabrowser.com/changelog',
    downloadPageUrl: 'https://polabrowser.com/download',
    ...overrides
  }
}

describe('updater manifest', () => {
  it('parses a manifest and ignores the installer metadata', () => {
    const parsed = manifestSchema.parse(payload({ artifact: { url: 'https://example.com/a.zip' }, downloadMode: 'direct' }))
    expect(parsed.version).toBe('1.0.2')
    expect(parsed).not.toHaveProperty('artifact')
  })

  it('rejects an unknown channel and a non-HTTPS download page', () => {
    expect(manifestSchema.safeParse(payload({ channel: 'beta' })).success).toBe(false)
    expect(manifestSchema.safeParse(payload({ downloadPageUrl: 'http://example.com/download' })).success).toBe(false)
  })

  it('validates the envelope shape', () => {
    expect(envelopeSchema.safeParse({ format: 'pola-update-envelope-v1', payload: 'abc', signature: 'def' }).success).toBe(true)
    expect(envelopeSchema.safeParse({ format: 'other', payload: 'abc', signature: 'def' }).success).toBe(false)
  })

  it('compares semantic versions including prereleases', () => {
    expect(compareSemver('1.0.2', '1.0.1')).toBe(1)
    expect(compareSemver('1.0.1', '1.0.2')).toBe(-1)
    expect(compareSemver('1.0.2', '1.0.2')).toBe(0)
    expect(compareSemver('1.10.0', '1.9.9')).toBe(1)
    expect(compareSemver('1.0.0', '1.0.0-beta.1')).toBe(1)
    expect(compareSemver('1.0.0-beta.2', '1.0.0-beta.1')).toBe(1)
  })

  it('discards downgrades and equal builds', () => {
    expect(isNewerVersion({ version: '1.0.2', buildVersion: 1012 }, '1.0.1', 1010)).toBe(true)
    expect(isNewerVersion({ version: '1.0.1', buildVersion: 1011 }, '1.0.1', 1010)).toBe(true)
    expect(isNewerVersion({ version: '1.0.1', buildVersion: 1010 }, '1.0.1', 1010)).toBe(false)
    expect(isNewerVersion({ version: '1.0.0', buildVersion: 2000 }, '1.0.1', 1010)).toBe(false)
  })

  it('checks macOS, Windows and Linux OS compatibility per platform', () => {
    expect(compareDottedVersions('14.5.0', '13.0')).toBe(1)

    const winManifest = manifestSchema.parse({
      ...payload(),
      minMacOS: undefined,
      minWindows: '10.0.19041'
    })
    expect(requiredMinOs(winManifest, 'win32')).toBe('10.0.19041')
    expect(isMinOsCompatible(winManifest, '10.0.22631', 'win32')).toBe(true)
    expect(isMinOsCompatible(winManifest, '10.0.19041', 'win32')).toBe(true)
    expect(isMinOsCompatible(winManifest, '10.0.17763', 'win32')).toBe(false)
    // A macOS-only minMacOS field must not block Windows 10/11 builds.
    expect(isMinOsCompatible({ minMacOS: '13.0' }, '10.0.22631', 'win32')).toBe(true)

    const linuxManifest = manifestSchema.parse({
      schemaVersion: 1,
      channel: 'stable',
      version: '1.0.2',
      buildVersion: 1012,
      releasedAt: '2026-12-28T10:00:00Z',
      minLinux: '5.15',
      rolloutPercent: 100
    })
    expect(requiredMinOs(linuxManifest, 'linux')).toBe('5.15')
    expect(isMinOsCompatible(linuxManifest, '6.8.0-generic', 'linux')).toBe(true)
    expect(isMinOsCompatible(linuxManifest, '5.15.0', 'linux')).toBe(true)
    expect(isMinOsCompatible(linuxManifest, '5.4.0', 'linux')).toBe(false)
    expect(isMinOsCompatible({ minMacOS: '13.0' }, '6.8.0', 'linux')).toBe(true)
    expect(manifestSchema.safeParse({ ...payload(), minMacOS: undefined, minWindows: undefined, minLinux: undefined }).success).toBe(false)
  })

  it('applies staged rollout percentages deterministically', () => {
    expect(isInRollout(9, 10)).toBe(true)
    expect(isInRollout(10, 10)).toBe(false)
    expect(isInRollout(99, 100)).toBe(true)
    expect(isInRollout(0, 0)).toBe(false)
  })
})
