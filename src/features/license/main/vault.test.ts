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

vi.mock('./platform', () => ({ licensePlatform: 'darwin' }))

import { forgetKey, isSecureStorageAvailable, readKey, storeKey } from './vault'

describe('license key vault', () => {
  beforeEach(() => {
    mockState.available = false
    mockState.encrypted.clear()
    forgetKey()
  })

  it('keeps the key in memory when safeStorage is unavailable', () => {
    expect(isSecureStorageAvailable()).toBe(false)
    expect(storeKey('KEY-1234')).toBeNull()
    expect(readKey(null)).toBe('KEY-1234')
    forgetKey()
    expect(readKey(null)).toBeNull()
  })

  it('encrypts the key with safeStorage when available', () => {
    mockState.available = true
    const blob = storeKey('KEY-1234')
    expect(blob).not.toBeNull()
    expect(blob).not.toContain('KEY-1234')
    expect(readKey(blob)).toBe('KEY-1234')
  })

  it('returns null when decryption fails', () => {
    mockState.available = true
    forgetKey()
    expect(readKey('not-a-real-blob')).toBeNull()
  })
})
