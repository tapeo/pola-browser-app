import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mockState = vi.hoisted(() => ({
  backend: 'basic_text',
  available: true,
  userData: ''
}))

vi.mock('electron', () => ({
  app: {
    getPath: () => mockState.userData
  },
  safeStorage: {
    isEncryptionAvailable: () => mockState.available,
    getSelectedStorageBackend: () => mockState.backend,
    encryptString: (plain: string) => Buffer.from(`enc:${plain}`, 'utf8'),
    decryptString: (buffer: Buffer) => buffer.toString('utf8').replace(/^enc:/, '')
  }
}))

vi.mock('./platform', () => ({
  licensePlatform: 'linux'
}))

import { forgetKey, isSecureStorageAvailable, readKey, storeKey } from './vault'

describe('linux license key vault', () => {
  beforeEach(() => {
    mockState.backend = 'basic_text'
    mockState.available = true
    mockState.userData = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-vault-'))
    forgetKey()
  })

  afterEach(() => {
    forgetKey()
    fs.rmSync(mockState.userData, { recursive: true, force: true })
  })

  it('treats the basic_text backend as insecure and stores the key in a 0600 file', () => {
    expect(isSecureStorageAvailable()).toBe(false)
    const blob = storeKey('KEY-1234')
    expect(blob).toBe('file')
    const file = path.join(mockState.userData, 'license.key')
    expect(fs.readFileSync(file, 'utf8')).toBe('KEY-1234')
    if (process.platform !== 'win32') {
      expect(fs.statSync(file).mode & 0o777).toBe(0o600)
    }
  })

  it('reads the key back from the file after a restart', () => {
    fs.writeFileSync(path.join(mockState.userData, 'license.key'), 'KEY-5678', { mode: 0o600 })
    expect(readKey('file')).toBe('KEY-5678')
  })

  it('deletes the fallback file when the key is forgotten', () => {
    storeKey('KEY-1234')
    forgetKey()
    expect(fs.existsSync(path.join(mockState.userData, 'license.key'))).toBe(false)
  })

  it('uses safeStorage when a real keyring backend is selected', () => {
    mockState.backend = 'gnome_libsecret'
    expect(isSecureStorageAvailable()).toBe(true)
    const blob = storeKey('KEY-1234')
    expect(blob).not.toBe('file')
    expect(blob).not.toContain('KEY-1234')
    expect(readKey(blob)).toBe('KEY-1234')
  })
})
