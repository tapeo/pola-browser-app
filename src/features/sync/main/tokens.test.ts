import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockState = vi.hoisted(() => ({
  available: false,
  backend: 'gnome_libsecret',
  encrypted: new Map<string, string>()
}))

vi.mock('electron', () => ({
  safeStorage: {
    isEncryptionAvailable: () => mockState.available,
    getSelectedStorageBackend: () => mockState.backend,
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

import { forgetTokens, isSecureStorageAvailable, readTokens, storeTokens } from './tokens'

describe('sync token storage', () => {
  beforeEach(() => {
    mockState.available = false
    mockState.backend = 'gnome_libsecret'
    mockState.encrypted.clear()
    forgetTokens()
  })

  it('keeps tokens in memory when safeStorage is unavailable', () => {
    expect(isSecureStorageAvailable()).toBe(false)
    expect(storeTokens('{"accessToken":"a"}')).toBeNull()
    expect(readTokens(null)).toBe('{"accessToken":"a"}')
    forgetTokens()
    expect(readTokens(null)).toBeNull()
  })

  it('encrypts tokens with safeStorage when available', () => {
    mockState.available = true
    const blob = storeTokens('{"accessToken":"a"}')
    expect(blob).not.toBeNull()
    expect(blob).not.toContain('accessToken')
    expect(readTokens(blob)).toBe('{"accessToken":"a"}')
  })

  it('treats the Linux basic_text backend as insecure', () => {
    mockState.available = true
    mockState.backend = 'basic_text'
    expect(isSecureStorageAvailable()).toBe(false)
    expect(storeTokens('{"accessToken":"a"}')).toBeNull()
    expect(readTokens(null)).toBe('{"accessToken":"a"}')
  })

  it('does not leak plaintext when decryption fails', () => {
    mockState.available = true
    forgetTokens()
    expect(readTokens('not-a-real-blob')).toBeNull()
  })
})
