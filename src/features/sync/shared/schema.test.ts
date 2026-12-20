import { describe, expect, it } from 'vitest'
import { syncAccountSchema, syncEnvelopeSchema, syncSettingsSchema } from './schema'

const settings = {
  enabled: true,
  driveFolderId: null,
  driveFileId: null,
  lastKnownRemoteModifiedAt: 100,
  lastKnownRemoteHash: 'abc',
  lastLocalHash: 'abc',
  deviceId: 'device',
  deviceName: 'Mac',
  pendingApply: false,
  pendingRemoteModifiedAt: null,
  pendingRemoteHash: null,
  lastSyncAt: 100,
  lastSyncDeviceName: 'Mac'
}

function envelope(overrides: Record<string, unknown> = {}) {
  return {
    format: 'pola-sync',
    formatVersion: 1,
    generatedAt: '2026-12-17T00:00:00.000Z',
    deviceId: 'device',
    deviceName: 'Mac',
    appVersion: '0.1.0',
    contentHash: 'abc',
    slices: { tabs: { v: 1, data: { tabs: {} } } },
    files: { themes: {}, keybindings: null },
    ...overrides
  }
}

describe('sync schema', () => {
  it('accepts a valid envelope', () => {
    expect(syncEnvelopeSchema.safeParse(envelope()).success).toBe(true)
  })

  it('rejects a foreign format, wrong version or missing pieces', () => {
    expect(syncEnvelopeSchema.safeParse(envelope({ format: 'pola' })).success).toBe(false)
    expect(syncEnvelopeSchema.safeParse(envelope({ formatVersion: 2 })).success).toBe(false)
    const { files: _files, ...withoutFiles } = envelope()
    expect(syncEnvelopeSchema.safeParse(withoutFiles).success).toBe(false)
  })

  it('validates sync settings and account slices', () => {
    expect(syncSettingsSchema.safeParse(settings).success).toBe(true)
    expect(syncSettingsSchema.safeParse({ ...settings, enabled: 'yes' }).success).toBe(false)
    expect(syncAccountSchema.safeParse({ tokens: null, name: '', email: '', picture: '' }).success).toBe(true)
  })
})
