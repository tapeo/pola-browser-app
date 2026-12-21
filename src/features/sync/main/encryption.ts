import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto'
import {
  DEFAULT_SCRYPT_PARAMS,
  ENCRYPTION_VERSION,
  SALT_BYTES,
  IV_BYTES,
  AUTH_TAG_BYTES,
  SYNC_CONTAINER_VERSION,
  SYNC_FORMAT,
  type EncryptedEnvelope,
  type ScryptParams
} from '../shared/schema'

export type DecryptResult =
  | { ok: true; plaintext: Buffer }
  | { ok: false; code: 'wrongPassphrase' }

function deriveKey(passphrase: string, salt: Buffer, params: ScryptParams): Buffer {
  const memoryCost = 128 * params.N * params.r
  const maxmem = Math.max(64 * 1024 * 1024, memoryCost * 2 + 1024 * 1024)
  return scryptSync(Buffer.from(passphrase, 'utf8'), salt, params.keyLength, {
    N: params.N,
    r: params.r,
    p: params.p,
    maxmem
  })
}

function headerForAad(container: {
  format: string
  formatVersion: number
  encryption: {
    version: number
    algorithm: string
    kdf: string
    kdfParams: ScryptParams
    salt: string
    iv: string
  }
}): Buffer {
  const canonical = {
    format: container.format,
    formatVersion: container.formatVersion,
    encryption: {
      version: container.encryption.version,
      algorithm: container.encryption.algorithm,
      kdf: container.encryption.kdf,
      kdfParams: {
        N: container.encryption.kdfParams.N,
        r: container.encryption.kdfParams.r,
        p: container.encryption.kdfParams.p,
        keyLength: container.encryption.kdfParams.keyLength
      },
      salt: container.encryption.salt,
      iv: container.encryption.iv
    }
  }
  return Buffer.from(JSON.stringify(canonical), 'utf8')
}

export function encryptPayload(
  plaintext: Buffer,
  passphrase: string,
  params: ScryptParams = DEFAULT_SCRYPT_PARAMS
): EncryptedEnvelope {
  const salt = randomBytes(SALT_BYTES)
  const iv = randomBytes(IV_BYTES)
  const key = deriveKey(passphrase, salt, params)
  const header: {
    format: typeof SYNC_FORMAT
    formatVersion: typeof SYNC_CONTAINER_VERSION
    encryption: Omit<EncryptedEnvelope['encryption'], 'tag'>
  } = {
    format: SYNC_FORMAT,
    formatVersion: SYNC_CONTAINER_VERSION,
    encryption: {
      version: ENCRYPTION_VERSION,
      algorithm: 'aes-256-gcm',
      kdf: 'scrypt',
      kdfParams: params,
      salt: salt.toString('base64'),
      iv: iv.toString('base64')
    }
  }
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(headerForAad(header))
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()])
  const tag = cipher.getAuthTag()
  return {
    format: SYNC_FORMAT,
    formatVersion: SYNC_CONTAINER_VERSION,
    encryption: {
      ...header.encryption,
      tag: tag.toString('base64')
    },
    ciphertext: ciphertext.toString('base64')
  }
}

export function decryptPayload(container: EncryptedEnvelope, passphrase: string): DecryptResult {
  const salt = Buffer.from(container.encryption.salt, 'base64')
  const iv = Buffer.from(container.encryption.iv, 'base64')
  const tag = Buffer.from(container.encryption.tag, 'base64')
  if (salt.length !== SALT_BYTES || iv.length !== IV_BYTES || tag.length !== AUTH_TAG_BYTES) {
    return { ok: false, code: 'wrongPassphrase' }
  }
  const key = deriveKey(passphrase, salt, container.encryption.kdfParams)
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, iv)
    decipher.setAAD(headerForAad(container))
    decipher.setAuthTag(tag)
    const ciphertext = Buffer.from(container.ciphertext, 'base64')
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()])
    return { ok: true, plaintext }
  } catch {
    return { ok: false, code: 'wrongPassphrase' }
  }
}
