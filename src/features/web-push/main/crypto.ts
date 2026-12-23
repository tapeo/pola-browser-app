import { createCipheriv, createDecipheriv, createECDH, hkdfSync, randomBytes } from 'node:crypto'

// Web Push message encryption (RFC 8291 aes128gcm, plus the older aesgcm draft some servers still use).

const TAG_LENGTH = 16
const AES128GCM_HEADER_FIXED = 21
const DEFAULT_AESGCM_RECORD_SIZE = 4096
const MAX_RECORD_SIZE = 1024 * 1024

export interface PushKeys {
  // Raw 32-byte P-256 private key of the subscription.
  privateKey: Buffer
  // Uncompressed 65-byte P-256 public key.
  publicKey: Buffer
  // 16-byte authentication secret.
  auth: Buffer
}

export interface AesgcmParams {
  salt: Buffer
  senderPublicKey: Buffer
  recordSize: number
}

export function toBase64Url(data: Uint8Array): string {
  return Buffer.from(data).toString('base64url')
}

export function fromBase64Url(text: string): Buffer {
  return Buffer.from(text, 'base64url')
}

export function generatePushKeys(): PushKeys {
  const ecdh = createECDH('prime256v1')
  ecdh.generateKeys()
  return { privateKey: ecdh.getPrivateKey(), publicKey: ecdh.getPublicKey(), auth: randomBytes(16) }
}

function derive(ikm: Uint8Array, salt: Uint8Array, info: Uint8Array, length: number): Buffer {
  return Buffer.from(hkdfSync('sha256', ikm, salt, info, length))
}

function sharedSecret(privateKey: Buffer, peerPublicKey: Buffer): Buffer {
  const ecdh = createECDH('prime256v1')
  ecdh.setPrivateKey(privateKey)
  return ecdh.computeSecret(peerPublicKey)
}

function recordNonce(base: Buffer, sequence: number): Buffer {
  const nonce = Buffer.from(base)
  // The sequence number is XORed into the last bytes of the 96-bit nonce, big endian.
  const counter = Buffer.alloc(4)
  counter.writeUInt32BE(sequence >>> 0)
  for (let index = 0; index < 4; index += 1) {
    nonce[nonce.length - 4 + index] ^= counter[index]
  }
  return nonce
}

function decryptRecord(key: Buffer, nonce: Buffer, record: Buffer): Buffer {
  if (record.length < TAG_LENGTH) {
    throw new Error('Record too short')
  }
  const decipher = createDecipheriv('aes-128-gcm', key, nonce)
  decipher.setAuthTag(record.subarray(record.length - TAG_LENGTH))
  return Buffer.concat([decipher.update(record.subarray(0, record.length - TAG_LENGTH)), decipher.final()])
}

function validateRecordSize(recordSize: number): void {
  if (!Number.isInteger(recordSize) || recordSize < TAG_LENGTH + 2 || recordSize > MAX_RECORD_SIZE) {
    throw new Error('Invalid record size')
  }
}

export function decryptAes128gcm(body: Buffer, keys: PushKeys): Buffer {
  if (body.length < AES128GCM_HEADER_FIXED) {
    throw new Error('Message too short')
  }
  const salt = body.subarray(0, 16)
  const recordSize = body.readUInt32BE(16)
  const keyIdLength = body[20]
  const headerLength = AES128GCM_HEADER_FIXED + keyIdLength
  if (keyIdLength !== 65 || body.length <= headerLength) {
    throw new Error('Invalid message header')
  }
  validateRecordSize(recordSize)
  const senderPublicKey = body.subarray(AES128GCM_HEADER_FIXED, headerLength)
  const secret = sharedSecret(keys.privateKey, senderPublicKey)
  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), keys.publicKey, senderPublicKey])
  const ikm = derive(secret, keys.auth, keyInfo, 32)
  const cek = derive(ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16)
  const nonceBase = derive(ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12)
  const ciphertext = body.subarray(headerLength)
  const parts: Buffer[] = []
  let sequence = 0
  for (let offset = 0; offset < ciphertext.length; offset += recordSize) {
    const last = offset + recordSize >= ciphertext.length
    const plain = decryptRecord(cek, recordNonce(nonceBase, sequence), ciphertext.subarray(offset, offset + recordSize))
    let end = plain.length
    while (end > 0 && plain[end - 1] === 0) {
      end -= 1
    }
    if (end === 0) {
      throw new Error('Missing padding delimiter')
    }
    const delimiter = plain[end - 1]
    if ((last && delimiter !== 2) || (!last && delimiter !== 1)) {
      throw new Error('Invalid padding delimiter')
    }
    parts.push(plain.subarray(0, end - 1))
    sequence += 1
  }
  return Buffer.concat(parts)
}

export function decryptAesgcm(body: Buffer, keys: PushKeys, params: AesgcmParams): Buffer {
  validateRecordSize(params.recordSize)
  if (params.salt.length !== 16 || params.senderPublicKey.length !== 65) {
    throw new Error('Invalid message parameters')
  }
  const secret = sharedSecret(keys.privateKey, params.senderPublicKey)
  const ikm = derive(secret, keys.auth, Buffer.from('Content-Encoding: auth\0'), 32)
  const length = Buffer.alloc(2)
  length.writeUInt16BE(65)
  const context = Buffer.concat([Buffer.from('P-256\0'), length, keys.publicKey, length, params.senderPublicKey])
  const cek = derive(ikm, params.salt, Buffer.concat([Buffer.from('Content-Encoding: aesgcm\0'), context]), 16)
  const nonceBase = derive(ikm, params.salt, Buffer.concat([Buffer.from('Content-Encoding: nonce\0'), context]), 12)
  const chunk = params.recordSize + TAG_LENGTH
  const parts: Buffer[] = []
  let sequence = 0
  for (let offset = 0; offset < body.length; offset += chunk) {
    const plain = decryptRecord(cek, recordNonce(nonceBase, sequence), body.subarray(offset, offset + chunk))
    if (plain.length < 2) {
      throw new Error('Invalid padding')
    }
    const padding = plain.readUInt16BE(0)
    if (2 + padding > plain.length || plain.subarray(2, 2 + padding).some((byte) => byte !== 0)) {
      throw new Error('Invalid padding')
    }
    parts.push(plain.subarray(2 + padding))
    sequence += 1
  }
  return Buffer.concat(parts)
}

export interface IncomingMessageHeaders {
  encoding?: string
  encryption?: string
  crypto_key?: string
}

function headerParam(value: string | undefined, name: string): string | null {
  if (!value) {
    return null
  }
  for (const part of value.split(/[;,]/)) {
    const [key, ...rest] = part.trim().split('=')
    if (key === name) {
      return rest.join('=').replace(/^"|"$/g, '')
    }
  }
  return null
}

// Decrypts the data of an autopush `notification` message.
export function decryptPushData(data: string, headers: IncomingMessageHeaders | undefined, keys: PushKeys): Buffer {
  const body = fromBase64Url(data)
  const encoding = (headers?.encoding ?? 'aes128gcm').toLowerCase()
  if (encoding === 'aes128gcm') {
    return decryptAes128gcm(body, keys)
  }
  if (encoding === 'aesgcm') {
    const salt = headerParam(headers?.encryption, 'salt')
    const dh = headerParam(headers?.crypto_key, 'dh')
    if (!salt || !dh) {
      throw new Error('Missing aesgcm parameters')
    }
    const rs = Number(headerParam(headers?.encryption, 'rs') ?? DEFAULT_AESGCM_RECORD_SIZE)
    return decryptAesgcm(body, keys, { salt: fromBase64Url(salt), senderPublicKey: fromBase64Url(dh), recordSize: rs })
  }
  throw new Error(`Unsupported encoding: ${encoding}`)
}

export interface EncryptOptions {
  salt?: Buffer
  senderPrivateKey?: Buffer
  recordSize?: number
}

// Used by tests and the local push server of the end-to-end suite; Pola itself only receives.
export function encryptAes128gcm(
  plaintext: Uint8Array,
  userAgentPublicKey: Buffer,
  auth: Buffer,
  options: EncryptOptions = {}
): Buffer {
  const sender = createECDH('prime256v1')
  if (options.senderPrivateKey) {
    sender.setPrivateKey(options.senderPrivateKey)
  } else {
    sender.generateKeys()
  }
  const senderPublicKey = sender.getPublicKey()
  const salt = options.salt ?? randomBytes(16)
  const recordSize = options.recordSize ?? 4096
  const secret = sender.computeSecret(userAgentPublicKey)
  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), userAgentPublicKey, senderPublicKey])
  const ikm = derive(secret, auth, keyInfo, 32)
  const cek = derive(ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16)
  const nonceBase = derive(ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12)
  const header = Buffer.alloc(AES128GCM_HEADER_FIXED + senderPublicKey.length)
  salt.copy(header, 0)
  header.writeUInt32BE(recordSize, 16)
  header[20] = senderPublicKey.length
  senderPublicKey.copy(header, AES128GCM_HEADER_FIXED)
  const capacity = recordSize - TAG_LENGTH - 1
  const records: Buffer[] = []
  const data = Buffer.from(plaintext)
  let sequence = 0
  let offset = 0
  do {
    const slice = data.subarray(offset, offset + capacity)
    offset += capacity
    const last = offset >= data.length
    const padded = Buffer.concat([slice, Buffer.from([last ? 2 : 1])])
    const cipher = createCipheriv('aes-128-gcm', cek, recordNonce(nonceBase, sequence))
    records.push(Buffer.concat([cipher.update(padded), cipher.final(), cipher.getAuthTag()]))
    sequence += 1
  } while (offset < data.length)
  return Buffer.concat([header, ...records])
}
