import { describe, expect, it } from 'vitest'
import { decryptPayload, encryptPayload } from './encryption'
import type { EncryptedEnvelope } from '../shared/schema'

describe('sync encryption', () => {
  it('roundtrips and accepts different salts for the same passphrase', () => {
    const plaintext = Buffer.from('snapshot data', 'utf8')
    const first = encryptPayload(plaintext, 'same passphrase')
    const second = encryptPayload(plaintext, 'same passphrase')
    expect(first.encryption.salt).not.toBe(second.encryption.salt)
    const firstResult = decryptPayload(first, 'same passphrase')
    const secondResult = decryptPayload(second, 'same passphrase')
    expect(firstResult).toEqual({ ok: true, plaintext })
    expect(secondResult).toEqual({ ok: true, plaintext })
  })

  it('rejects a different passphrase and tampered header or ciphertext', () => {
    const plaintext = Buffer.from('snapshot data', 'utf8')
    const container = encryptPayload(plaintext, 'passphrase one')
    expect(decryptPayload(container, 'passphrase two').ok).toBe(false)

    const tamperedHeader: EncryptedEnvelope = {
      ...container,
      encryption: { ...container.encryption, salt: `${container.encryption.salt.slice(0, -4)}AAAA` }
    }
    expect(decryptPayload(tamperedHeader, 'passphrase one').ok).toBe(false)

    const tamperedIv: EncryptedEnvelope = {
      ...container,
      encryption: { ...container.encryption, iv: `${container.encryption.iv.slice(0, -4)}AAAA` }
    }
    expect(decryptPayload(tamperedIv, 'passphrase one').ok).toBe(false)

    const ciphertext = Buffer.from(container.ciphertext, 'base64')
    ciphertext[0] ^= 1
    const tamperedBody: EncryptedEnvelope = { ...container, ciphertext: ciphertext.toString('base64') }
    expect(decryptPayload(tamperedBody, 'passphrase one').ok).toBe(false)
  })
})
