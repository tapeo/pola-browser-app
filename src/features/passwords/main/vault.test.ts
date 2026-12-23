import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { PasswordVault, type VaultKeyProtector } from './vault'
import { VAULT_CORRUPTED_ERROR, VAULT_DUPLICATE_ERROR } from '../shared/types'

interface ProtectorState {
  available: boolean
  keys: Map<string, string>
}

function createProtector(state: ProtectorState): VaultKeyProtector {
  return {
    available: async () => state.available,
    protectKey: async (keyBase64) => {
      const blob = Buffer.from(keyBase64, 'utf8').toString('base64').split('').reverse().join('')
      state.keys.set(blob, keyBase64)
      return blob
    },
    unprotectKey: async (blob) => state.keys.get(blob) ?? null
  }
}

describe('password vault', () => {
  let dir = ''
  let state: ProtectorState
  let clock = 1000

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-passwords-vault-'))
    state = { available: true, keys: new Map() }
    clock = 1000
  })

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true })
  })

  function newVault(debounceMs = 5): PasswordVault {
    return new PasswordVault({
      dir,
      protector: createProtector(state),
      now: () => {
        clock += 1
        return clock
      },
      newId: () => `id-${clock}`,
      lastUsedDebounceMs: debounceMs
    })
  }

  it('stores entries encrypted and reloads them with the protected key', async () => {
    const vault = newVault()
    await vault.addEntry({
      site: 'github.com',
      url: 'https://github.com',
      username: 'alice',
      password: 'super-secret-password',
      profileId: 'profile-a',
      secured: true
    })
    const raw = fs.readFileSync(path.join(dir, 'passwords.vault'), 'utf8')
    expect(raw).not.toContain('alice')
    expect(raw).not.toContain('super-secret-password')
    expect(raw).not.toContain('github.com')
    expect(raw).not.toContain('profile-a')
    expect(raw).toContain('"format":"pola-passwords"')
    expect(raw).toContain('"version":1')

    const reloaded = newVault()
    await reloaded.ensureLoaded()
    expect(reloaded.isCorrupted).toBe(false)
    expect(reloaded.entries()).toHaveLength(1)
    const entry = reloaded.entries()[0]
    expect(entry.site).toBe('github.com')
    expect(entry.username).toBe('alice')
    expect(entry.password).toBe('super-secret-password')
    expect(entry.profileId).toBe('profile-a')
    expect(entry.secured).toBe(true)
  })

  it('fails to read the vault without the computer key', async () => {
    const vault = newVault()
    await vault.addEntry({
      site: 'example.com',
      url: 'https://example.com',
      username: 'bob',
      password: 'secret',
      profileId: null,
      secured: true
    })
    const otherComputer = new PasswordVault({ dir, protector: createProtector({ available: true, keys: new Map() }) })
    await otherComputer.ensureLoaded()
    expect(otherComputer.isCorrupted).toBe(true)
    expect(otherComputer.entries()).toHaveLength(0)
  })

  it('never overwrites a damaged vault and blocks writes', async () => {
    const filePath = path.join(dir, 'passwords.vault')
    fs.writeFileSync(filePath, 'not a vault', 'utf8')
    const vault = newVault()
    await vault.ensureLoaded()
    expect(vault.isCorrupted).toBe(true)
    expect(vault.status()).toEqual({ corrupted: true })
    await expect(
      vault.addEntry({
        site: 'example.com',
        url: 'https://example.com',
        username: 'bob',
        password: 'secret',
        profileId: null,
        secured: true
      })
    ).rejects.toThrow(VAULT_CORRUPTED_ERROR)
    expect(fs.readFileSync(filePath, 'utf8')).toBe('not a vault')
  })

  it('reads the backup read-only when the main vault is damaged', async () => {
    const vault = newVault()
    await vault.addEntry({
      site: 'example.com',
      url: 'https://example.com',
      username: 'bob',
      password: 'secret',
      profileId: null,
      secured: true
    })
    const filePath = path.join(dir, 'passwords.vault')
    fs.copyFileSync(filePath, path.join(dir, 'passwords.bak'))
    fs.writeFileSync(filePath, 'broken', 'utf8')
    const recovered = newVault()
    await recovered.ensureLoaded()
    expect(recovered.isCorrupted).toBe(true)
    expect(recovered.entries()).toHaveLength(1)
    expect(recovered.entries()[0].password).toBe('secret')
    await expect(recovered.removeEntry(recovered.entries()[0].id)).rejects.toThrow(VAULT_CORRUPTED_ERROR)
    expect(fs.readFileSync(filePath, 'utf8')).toBe('broken')
  })

  it('keeps one login per site and username and keeps the first profile', async () => {
    const vault = newVault()
    await vault.saveLogin({
      site: 'example.com',
      url: 'https://example.com',
      username: 'bob',
      password: 'first',
      profileId: 'profile-a',
      secured: true
    })
    const unchanged = await vault.saveLogin({
      site: 'example.com',
      url: 'https://example.com',
      username: 'bob',
      password: 'first',
      profileId: 'profile-b',
      secured: true
    })
    expect(unchanged.action).toBe('unchanged')
    const updated = await vault.saveLogin({
      site: 'example.com',
      url: 'https://example.com',
      username: 'bob',
      password: 'second',
      profileId: 'profile-b',
      secured: true
    })
    expect(updated.action).toBe('updated')
    expect(vault.entries()).toHaveLength(1)
    expect(vault.entries()[0].password).toBe('second')
    expect(vault.entries()[0].profileId).toBe('profile-a')
    await expect(
      vault.addEntry({
        site: 'example.com',
        url: 'https://example.com',
        username: 'bob',
        password: 'third',
        profileId: null,
        secured: true
      })
    ).rejects.toThrow(VAULT_DUPLICATE_ERROR)
  })

  it('records usage lazily and persists it on flush', async () => {
    const vault = newVault(10000)
    const entry = await vault.addEntry({
      site: 'example.com',
      url: 'https://example.com',
      username: 'bob',
      password: 'secret',
      profileId: null,
      secured: true
    })
    const before = entry.lastUsedAt
    vault.recordUsage(entry.id)
    await vault.flush()
    const reloaded = newVault()
    await reloaded.ensureLoaded()
    expect(reloaded.entries()[0].lastUsedAt).toBeGreaterThan(before)
  })

  it('imports five thousand logins and reloads them quickly', async () => {
    const vault = newVault()
    const rows = []
    for (let index = 0; index < 5000; index += 1) {
      rows.push({
        site: `site${index}.example`,
        url: `https://site${index}.example`,
        username: `user${index}`,
        password: `password-${index}`,
        secured: true
      })
    }
    const started = Date.now()
    const result = await vault.importEntries(rows)
    expect(result.imported).toBe(5000)
    const reloaded = newVault()
    const reloadStarted = Date.now()
    await reloaded.ensureLoaded()
    expect(reloaded.entries()).toHaveLength(5000)
    const elapsed = Date.now() - reloadStarted
    expect(elapsed).toBeLessThan(3000)
    expect(Date.now() - started).toBeLessThan(6000)
    expect(fs.statSync(path.join(dir, 'passwords.vault')).size).toBeGreaterThan(1024)
  })

  it('stores blocked sites', async () => {
    const vault = newVault()
    await vault.blockSite('example.com')
    const reloaded = newVault()
    await reloaded.ensureLoaded()
    expect(reloaded.isBlocked('example.com')).toBe(true)
    expect(reloaded.blockedSites()).toEqual(['example.com'])
  })
})
