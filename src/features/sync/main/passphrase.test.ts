import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockState = vi.hoisted(() => ({
  available: false,
  encrypted: new Map<string, string>()
}))

vi.mock('electron', () => ({
  safeStorage: {
    isEncryptionAvailable: () => mockState.available,
    encryptString: (plain: string) => {
      const blob = `enc:${Buffer.from(plain, 'utf8').toString('hex')}`
      mockState.encrypted.set(blob, plain)
      return Buffer.from(blob, 'utf8')
    },
    decryptString: (buffer: Buffer) => {
      const blob = buffer.toString('utf8')
      const plain = mockState.encrypted.get(blob)
      if (!plain) {
        throw new Error('cannot decrypt')
      }
      return plain
    }
  }
}))

import { forgetPassphrase, readPassphrase, storePassphrase } from './passphrase'

describe('sync passphrase storage', () => {
  beforeEach(() => {
    mockState.available = false
    mockState.encrypted.clear()
    forgetPassphrase()
  })

  it('keeps the passphrase in memory when safeStorage is unavailable', () => {
    expect(storePassphrase('secret phrase')).toBeNull()
    expect(readPassphrase(null)).toBe('secret phrase')
    forgetPassphrase()
    expect(readPassphrase(null)).toBeNull()
  })

  it('encrypts the passphrase with safeStorage when available', () => {
    mockState.available = true
    const blob = storePassphrase('secret phrase')
    expect(blob).not.toBeNull()
    expect(blob).not.toContain('secret phrase')
    expect(readPassphrase(blob)).toBe('secret phrase')
  })

  it('does not leak plaintext when decryption fails', () => {
    mockState.available = true
    forgetPassphrase()
    expect(readPassphrase('not-a-real-blob')).toBeNull()
  })
})
