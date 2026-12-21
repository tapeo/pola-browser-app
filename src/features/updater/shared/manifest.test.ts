import { describe, expect, it } from 'vitest'
import {
  compareDottedVersions,
  compareSemver,
  envelopeSchema,
  isInRollout,
  isMinMacOSCompatible,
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
    downloadMode: 'direct',
    notes: ['Built-in automatic updates'],
    notesUrl: 'https://polabrowser.com/changelog',
    downloadPageUrl: 'https://polabrowser.com/download',
    artifact: {
      url: 'https://github.com/tapeo/pola-browser-app/releases/download/v1.0.2/Pola-1.0.2-arm64-mac.zip',
      sha256: 'A'.repeat(64),
      size: 1000
    },
    ...overrides
  }
}

describe('updater manifest', () => {
  it('parses a valid manifest and normalizes the sha256', () => {
    const parsed = manifestSchema.parse(payload())
    expect(parsed.version).toBe('1.0.2')
    expect(parsed.artifact.sha256).toBe('a'.repeat(64))
    expect(parsed.channel).toBe('stable')
  })

  it('rejects a non-HTTPS artifact and an unknown channel', () => {
    expect(manifestSchema.safeParse(payload({ artifact: { url: 'http://example.com/a.zip', sha256: 'a'.repeat(64), size: 1 } })).success).toBe(false)
    expect(manifestSchema.safeParse(payload({ channel: 'beta' })).success).toBe(false)
  })

  it('accepts the gated download mode for the future schema', () => {
    const parsed = manifestSchema.parse(payload({ downloadMode: 'gated', downloadEndpoint: 'https://updates.polabrowser.com/v1/mac-arm64/download' }))
    expect(parsed.downloadMode).toBe('gated')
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

  it('checks macOS and Windows OS compatibility per platform', () => {
    expect(compareDottedVersions('14.5.0', '13.0')).toBe(1)
    expect(isMinMacOSCompatible('13.0', '14.5.0')).toBe(true)
    expect(isMinMacOSCompatible('13.0', '13.0.0')).toBe(true)
    expect(isMinMacOSCompatible('13.0', '12.7.6')).toBe(false)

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
    // A manifest without either minMacOS or minWindows is rejected.
    expect(manifestSchema.safeParse({ ...payload(), minMacOS: undefined, minWindows: undefined }).success).toBe(false)
  })

  it('applies staged rollout percentages deterministically', () => {
    expect(isInRollout(9, 10)).toBe(true)
    expect(isInRollout(10, 10)).toBe(false)
    expect(isInRollout(99, 100)).toBe(true)
    expect(isInRollout(0, 0)).toBe(false)
  })
})
