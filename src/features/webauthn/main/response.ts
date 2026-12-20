import { decodeCborFirst, type CborValue } from './cbor'
import { base64UrlToBytes, bytesToBase64Url } from './encoding'

const SPKI_PREFIX = new Uint8Array([
  0x30, 0x59, 0x30, 0x13, 0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01, 0x06, 0x08, 0x2a, 0x86, 0x48, 0xce,
  0x3d, 0x03, 0x01, 0x07, 0x03, 0x42, 0x00, 0x04
])

export interface AttestationDetails {
  authenticatorData: string
  publicKey: string
  publicKeyAlgorithm: number
}

function asMap(value: CborValue): Map<CborValue, CborValue> {
  if (!(value instanceof Map)) {
    throw new Error('Invalid CBOR map')
  }
  return value
}

function asBytes(value: CborValue): Uint8Array {
  if (!(value instanceof Uint8Array)) {
    throw new Error('Invalid CBOR bytes')
  }
  return value
}

function asInteger(value: CborValue): number {
  if (typeof value === 'bigint') {
    return Number(value)
  }
  if (typeof value === 'number') {
    return value
  }
  throw new Error('Invalid CBOR integer')
}

function parseAuthData(authData: Uint8Array): { publicKey: Uint8Array } {
  if (authData.length < 55) {
    throw new Error('Truncated authenticator data')
  }
  const flags = authData[32]
  if ((flags & 0x40) === 0) {
    throw new Error('Missing attested credential data')
  }
  const credentialLength = (authData[53] << 8) | authData[54]
  const keyStart = 55 + credentialLength
  if (keyStart >= authData.length) {
    throw new Error('Truncated credential public key')
  }
  const decoded = decodeCborFirst(authData.slice(keyStart))
  const key = asMap(decoded.value)
  const keyType = asInteger(key.get(1) ?? 0)
  const algorithm = asInteger(key.get(3) ?? 0)
  const curve = asInteger(key.get(-1) ?? 0)
  const x = asBytes(key.get(-2) ?? new Uint8Array())
  const y = asBytes(key.get(-3) ?? new Uint8Array())
  if (keyType !== 2 || algorithm !== -7 || curve !== 1 || x.length !== 32 || y.length !== 32) {
    throw new Error('Unsupported credential public key')
  }
  const spki = new Uint8Array(SPKI_PREFIX.length + 64)
  spki.set(SPKI_PREFIX, 0)
  spki.set(x, SPKI_PREFIX.length)
  spki.set(y, SPKI_PREFIX.length + 32)
  return { publicKey: spki }
}

export function parseAttestation(attestationObjectBase64Url: string): AttestationDetails {
  const decoded = decodeCborFirst(base64UrlToBytes(attestationObjectBase64Url))
  const attestation = asMap(decoded.value)
  const authData = asBytes(attestation.get('authData') ?? new Uint8Array())
  const { publicKey } = parseAuthData(authData)
  return {
    authenticatorData: bytesToBase64Url(authData),
    publicKey: bytesToBase64Url(publicKey),
    publicKeyAlgorithm: -7
  }
}
