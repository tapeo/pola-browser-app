import { describe, expect, it } from 'vitest'
import { decodeCborFirst } from './cbor'
import { base64UrlToBytes, bytesToBase64Url } from './encoding'
import { parseAttestation } from './response'

type Encodable = number | string | boolean | null | Uint8Array | Encodable[] | Map<Encodable, Encodable>

function encodeLength(major: number, length: number): Uint8Array {
  if (length < 24) {
    return new Uint8Array([(major << 5) | length])
  }
  if (length < 256) {
    return new Uint8Array([(major << 5) | 24, length])
  }
  return new Uint8Array([(major << 5) | 25, length >> 8, length & 0xff])
}

function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0)
  const output = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    output.set(part, offset)
    offset += part.length
  }
  return output
}

function encodeCbor(value: Encodable): Uint8Array {
  if (typeof value === 'number') {
    if (value >= 0) {
      return concat([encodeLength(0, value), new Uint8Array(0)])
    }
    return concat([encodeLength(1, -1 - value), new Uint8Array(0)])
  }
  if (typeof value === 'string') {
    const bytes = new TextEncoder().encode(value)
    return concat([encodeLength(3, bytes.length), bytes])
  }
  if (typeof value === 'boolean') {
    if (value) {
      return new Uint8Array([0xf5])
    }
    return new Uint8Array([0xf4])
  }
  if (value === null) {
    return new Uint8Array([0xf6])
  }
  if (value instanceof Uint8Array) {
    return concat([encodeLength(2, value.length), value])
  }
  if (Array.isArray(value)) {
    return concat([encodeLength(4, value.length), ...value.map(encodeCbor)])
  }
  const entries: Uint8Array[] = []
  for (const [key, entryValue] of value) {
    entries.push(encodeCbor(key), encodeCbor(entryValue))
  }
  return concat([encodeLength(5, value.size), ...entries])
}

function bytes(length: number, fill: number): Uint8Array {
  return new Uint8Array(length).fill(fill)
}

function fixture(): { attestationObject: Uint8Array; authData: Uint8Array; x: Uint8Array; y: Uint8Array } {
  const x = new Uint8Array(32).map((_value, index) => index)
  const y = new Uint8Array(32).map((_value, index) => 255 - index)
  const coseKey = new Map<Encodable, Encodable>([
    [1, 2],
    [3, -7],
    [-1, 1],
    [-2, x],
    [-3, y]
  ])
  const credentialId = new Uint8Array(16).map((_value, index) => index + 1)
  const authData = concat([
    bytes(32, 0),
    new Uint8Array([0x41]),
    bytes(4, 0),
    bytes(16, 0),
    new Uint8Array([credentialId.length >> 8, credentialId.length & 0xff]),
    credentialId,
    encodeCbor(coseKey)
  ])
  const attestationObject = encodeCbor(
    new Map<Encodable, Encodable>([
      ['fmt', 'none'],
      ['attStmt', new Map()],
      ['authData', authData]
    ])
  )
  return { attestationObject, authData, x, y }
}

describe('decodeCborFirst', () => {
  it('decodes nested maps, arrays, bytes and booleans', () => {
    const encoded = encodeCbor(
      new Map<Encodable, Encodable>([
        ['list', [1, -2, true, false, null]],
        ['data', new Uint8Array([9, 8])]
      ])
    )
    const decoded = decodeCborFirst(encoded).value
    expect(decoded instanceof Map).toBe(true)
    if (decoded instanceof Map) {
      expect(decoded.get('list')).toEqual([1, -2, true, false, null])
      expect(decoded.get('data')).toEqual(new Uint8Array([9, 8]))
    }
  })
})

describe('parseAttestation', () => {
  it('extracts authenticator data and the ES256 public key as SPKI', () => {
    const { attestationObject, authData, x, y } = fixture()
    const details = parseAttestation(bytesToBase64Url(attestationObject))
    expect(details.authenticatorData).toBe(bytesToBase64Url(authData))
    expect(details.publicKeyAlgorithm).toBe(-7)
    const spki = base64UrlToBytes(details.publicKey)
    expect(spki.length).toBe(91)
    expect(Array.from(spki.slice(0, 27))).toEqual([
      0x30, 0x59, 0x30, 0x13, 0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01, 0x06, 0x08, 0x2a, 0x86, 0x48,
      0xce, 0x3d, 0x03, 0x01, 0x07, 0x03, 0x42, 0x00, 0x04
    ])
    expect(Array.from(spki.slice(27, 59))).toEqual(Array.from(x))
    expect(Array.from(spki.slice(59, 91))).toEqual(Array.from(y))
  })

  it('rejects a credential public key that is not ES256', () => {
    const x = bytes(32, 1)
    const y = bytes(32, 2)
    const coseKey = new Map<Encodable, Encodable>([
      [1, 2],
      [3, -8],
      [-1, 1],
      [-2, x],
      [-3, y]
    ])
    const credentialId = new Uint8Array(4)
    const authData = concat([
      bytes(32, 0),
      new Uint8Array([0x41]),
      bytes(4, 0),
      bytes(16, 0),
      new Uint8Array([0, credentialId.length]),
      credentialId,
      encodeCbor(coseKey)
    ])
    const attestationObject = encodeCbor(
      new Map<Encodable, Encodable>([
        ['fmt', 'none'],
        ['attStmt', new Map()],
        ['authData', authData]
      ])
    )
    expect(() => parseAttestation(bytesToBase64Url(attestationObject))).toThrow()
  })
})
