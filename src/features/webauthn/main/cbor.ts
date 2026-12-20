export type CborValue = number | bigint | boolean | null | string | Uint8Array | CborValue[] | Map<CborValue, CborValue>

export interface Decoded {
  value: CborValue
  next: number
}

function readLength(bytes: Uint8Array, offset: number, additional: number): Decoded {
  if (additional < 24) {
    return { value: additional, next: offset }
  }
  if (additional === 24) {
    ensureAvailable(bytes, offset, 1)
    return { value: bytes[offset], next: offset + 1 }
  }
  if (additional === 25) {
    ensureAvailable(bytes, offset, 2)
    return { value: (bytes[offset] << 8) | bytes[offset + 1], next: offset + 2 }
  }
  if (additional === 26) {
    ensureAvailable(bytes, offset, 4)
    const value = bytes[offset] * 16777216 + (bytes[offset + 1] << 16) + (bytes[offset + 2] << 8) + bytes[offset + 3]
    return { value, next: offset + 4 }
  }
  throw new Error('Unsupported CBOR length encoding')
}

function ensureAvailable(bytes: Uint8Array, offset: number, length: number): void {
  if (offset + length > bytes.length) {
    throw new Error('Truncated CBOR data')
  }
}

function decodeText(bytes: Uint8Array, offset: number, length: number): string {
  ensureAvailable(bytes, offset, length)
  return new TextDecoder().decode(bytes.slice(offset, offset + length))
}

function decodeItem(bytes: Uint8Array, start: number): Decoded {
  ensureAvailable(bytes, start, 1)
  const initial = bytes[start]
  const major = initial >> 5
  const additional = initial & 31
  if (additional === 31) {
    throw new Error('Indefinite CBOR items are not supported')
  }
  const lengthInfo = readLength(bytes, start + 1, additional)
  const length = Number(lengthInfo.value)
  let offset = lengthInfo.next

  if (major === 0) {
    return { value: length, next: offset }
  }
  if (major === 1) {
    return { value: -1 - length, next: offset }
  }
  if (major === 2) {
    ensureAvailable(bytes, offset, length)
    const value = bytes.slice(offset, offset + length)
    return { value, next: offset + length }
  }
  if (major === 3) {
    const value = decodeText(bytes, offset, length)
    return { value, next: offset + length }
  }
  if (major === 4) {
    const values: CborValue[] = []
    for (let index = 0; index < length; index += 1) {
      const item = decodeItem(bytes, offset)
      values.push(item.value)
      offset = item.next
    }
    return { value: values, next: offset }
  }
  if (major === 5) {
    const map = new Map<CborValue, CborValue>()
    for (let index = 0; index < length; index += 1) {
      const key = decodeItem(bytes, offset)
      const value = decodeItem(bytes, key.next)
      map.set(key.value, value.value)
      offset = value.next
    }
    return { value: map, next: offset }
  }
  if (major === 7) {
    if (additional === 20) {
      return { value: false, next: offset }
    }
    if (additional === 21) {
      return { value: true, next: offset }
    }
    if (additional === 22) {
      return { value: null, next: offset }
    }
    throw new Error('Unsupported CBOR simple value')
  }
  throw new Error('Unsupported CBOR major type')
}

export function decodeCborFirst(bytes: Uint8Array): Decoded {
  return decodeItem(bytes, 0)
}
