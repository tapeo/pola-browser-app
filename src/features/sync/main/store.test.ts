import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { SyncRepo } from './store'

function tempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'pola-sync-repo-'))
}

describe('SyncRepo', () => {
  it('creates defaults with a device id and name and persists slice updates', () => {
    const dir = tempDir()
    const repo = new SyncRepo(dir, { saveDelayMs: 5 })
    repo.load()
    const settings = repo.settings()
    expect(settings.deviceId.length).toBeGreaterThan(0)
    expect(settings.deviceName.length).toBeGreaterThan(0)
    expect(settings.enabled).toBe(false)
    expect(settings.pendingApply).toBe(false)
    expect(settings.passphrase ?? null).toBeNull()
    repo.updateSettings((draft) => {
      draft.enabled = true
      draft.lastKnownRemoteModifiedAt = 1234
      draft.lastKnownRemoteHash = 'hash'
      draft.passphrase = 'passphrase-blob'
    })
    repo.updateAccount((draft) => {
      draft.tokens = 'blob'
      draft.name = 'Test User'
      draft.email = 'test@example.com'
    })
    repo.flush()

    const reloaded = new SyncRepo(dir)
    reloaded.load()
    expect(reloaded.settings().enabled).toBe(true)
    expect(reloaded.settings().lastKnownRemoteModifiedAt).toBe(1234)
    expect(reloaded.settings().passphrase).toBe('passphrase-blob')
    expect(reloaded.settings().deviceId).toBe(settings.deviceId)
    expect(reloaded.account().email).toBe('test@example.com')
    expect(reloaded.account().tokens).toBe('blob')
  })

  it('clears the account but keeps sync settings', () => {
    const dir = tempDir()
    const repo = new SyncRepo(dir, { saveDelayMs: 5 })
    repo.load()
    repo.updateSettings((draft) => {
      draft.lastKnownRemoteHash = 'hash'
    })
    repo.updateAccount((draft) => {
      draft.tokens = 'blob'
      draft.name = 'Test User'
      draft.email = 'test@example.com'
    })
    repo.clearAccount()
    expect(repo.account()).toEqual({ tokens: null, name: '', email: '', picture: '' })
    expect(repo.settings().lastKnownRemoteHash).toBe('hash')
  })
})
