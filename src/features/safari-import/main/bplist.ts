export interface PlistDict {
  [key: string]: PlistValue
}

export type PlistValue = null | boolean | number | string | Date | Uint8Array | PlistValue[] | PlistDict

export class BinaryPlistError extends Error {
  constructor() {
    super('Invalid binary plist')
    this.name = 'BinaryPlistError'
  }
}

const HEADER = 'bplist00'
const HEADER_SIZE = 8
const TRAILER_SIZE = 32
const MIN_LENGTH = HEADER_SIZE + TRAILER_SIZE
const MAX_DEPTH = 64
const MAX_INTEGER_BYTES = 16
const MAX_COUNT_BYTES = 8
const APPLE_EPOCH_MS = Date.UTC(2001, 0, 1)
const MARKER_NULL = 0x00
const MARKER_FALSE = 0x08
const MARKER_TRUE = 0x09
const MARKER_DATE = 0x33
const KIND_NULL_BOOL = 0x0
const KIND_INT = 0x1
const KIND_REAL = 0x2
const KIND_DATE = 0x3
const KIND_DATA = 0x4
const KIND_ASCII = 0x5
const KIND_UTF16 = 0x6
const KIND_UID = 0x8
const KIND_ARRAY = 0xa
const KIND_SET = 0xc
const KIND_DICT = 0xd
const EXTENDED_COUNT = 0x0f
const REAL_FLOAT = 2
const REAL_DOUBLE = 3
const MAX_UID_BYTES = 16
const MAX_REF_BYTES = 4
const MAX_OFFSET_BYTES = 8
const MIN_OFFSET_BYTES = 1
const MIN_REFS = 1
const MIN_OBJECTS = 1

function readBigEndian(buffer: Buffer, offset: number, size: number): bigint {
  let value = 0n
  for (let index = 0; index < size; index += 1) {
    value = (value << 8n) | BigInt(buffer[offset + index])
  }
  return value
}

function readUnsigned(buffer: Buffer, offset: number, size: number): number {
  return Number(readBigEndian(buffer, offset, size))
}

export function parseBinaryPlist(buffer: Buffer): PlistValue {
  return new BinaryPlistParser(buffer).parse()
}

class BinaryPlistParser {
  private readonly buffer: Buffer
  private readonly offsetIntSize: number
  private readonly objectRefSize: number
  private readonly numObjects: number
  private readonly topObject: number
  private readonly offsetTableOffset: number
  private readonly cache = new Map<number, PlistValue>()
  private readonly active = new Set<number>()

  constructor(buffer: Buffer) {
    this.buffer = buffer
    if (buffer.length < MIN_LENGTH) {
      throw new BinaryPlistError()
    }
    if (buffer.toString('latin1', 0, HEADER_SIZE) !== HEADER) {
      throw new BinaryPlistError()
    }
    const trailer = buffer.length - TRAILER_SIZE
    this.offsetIntSize = buffer[trailer + 6]
    this.objectRefSize = buffer[trailer + 7]
    if (this.offsetIntSize < MIN_OFFSET_BYTES || this.offsetIntSize > MAX_OFFSET_BYTES) {
      throw new BinaryPlistError()
    }
    if (this.objectRefSize < MIN_REFS || this.objectRefSize > MAX_REF_BYTES) {
      throw new BinaryPlistError()
    }
    this.numObjects = readUnsigned(buffer, trailer + 8, 8)
    this.topObject = readUnsigned(buffer, trailer + 16, 8)
    this.offsetTableOffset = readUnsigned(buffer, trailer + 24, 8)
    if (this.numObjects < MIN_OBJECTS || this.topObject >= this.numObjects) {
      throw new BinaryPlistError()
    }
    if (this.offsetTableOffset < HEADER_SIZE) {
      throw new BinaryPlistError()
    }
    if (this.offsetTableOffset + this.numObjects * this.offsetIntSize > trailer) {
      throw new BinaryPlistError()
    }
  }

  parse(): PlistValue {
    return this.decodeRef(this.topObject, 0)
  }

  private ensure(position: number, size: number): void {
    if (size < 0 || position < HEADER_SIZE || position + size > this.offsetTableOffset) {
      throw new BinaryPlistError()
    }
  }

  private offsetFor(ref: number): number {
    if (ref < 0 || ref >= this.numObjects) {
      throw new BinaryPlistError()
    }
    const entry = this.offsetTableOffset + ref * this.offsetIntSize
    const offset = readUnsigned(this.buffer, entry, this.offsetIntSize)
    if (offset < HEADER_SIZE || offset >= this.offsetTableOffset) {
      throw new BinaryPlistError()
    }
    return offset
  }

  private decodeRef(ref: number, depth: number): PlistValue {
    if (depth > MAX_DEPTH) {
      throw new BinaryPlistError()
    }
    const cached = this.cache.get(ref)
    if (cached !== undefined) {
      return cached
    }
    if (this.active.has(ref)) {
      throw new BinaryPlistError()
    }
    this.active.add(ref)
    const value = this.decodeObject(this.offsetFor(ref), depth)
    this.active.delete(ref)
    this.cache.set(ref, value)
    return value
  }

  private decodeObject(offset: number, depth: number): PlistValue {
    const kind = this.buffer[offset] >> 4
    const low = this.buffer[offset] & 0x0f
    const start = offset + 1
    if (kind === KIND_NULL_BOOL) {
      return this.decodeSimple(this.buffer[offset])
    }
    if (kind === KIND_INT) {
      return this.decodeInteger(start, low)
    }
    if (kind === KIND_REAL) {
      return this.decodeReal(start, low)
    }
    if (kind === KIND_DATE) {
      return this.decodeDate(this.buffer[offset], start)
    }
    if (kind === KIND_DATA) {
      return this.decodeData(start, low)
    }
    if (kind === KIND_ASCII) {
      return this.decodeAsciiString(start, low)
    }
    if (kind === KIND_UTF16) {
      return this.decodeUtf16String(start, low)
    }
    if (kind === KIND_UID) {
      return this.decodeUid(start, low)
    }
    if (kind === KIND_ARRAY || kind === KIND_SET) {
      return this.decodeArray(start, low, depth)
    }
    if (kind === KIND_DICT) {
      return this.decodeDict(start, low, depth)
    }
    throw new BinaryPlistError()
  }

  private decodeSimple(marker: number): PlistValue {
    if (marker === MARKER_NULL) {
      return null
    }
    if (marker === MARKER_FALSE) {
      return false
    }
    if (marker === MARKER_TRUE) {
      return true
    }
    throw new BinaryPlistError()
  }

  private decodeInteger(start: number, low: number): PlistValue {
    const bytes = 1 << low
    if (bytes > MAX_INTEGER_BYTES) {
      throw new BinaryPlistError()
    }
    this.ensure(start, bytes)
    if (bytes === 16) {
      return Number(this.buffer.readBigInt64BE(start + 8))
    }
    if (bytes === 8) {
      return Number(this.buffer.readBigInt64BE(start))
    }
    return readUnsigned(this.buffer, start, bytes)
  }

  private decodeReal(start: number, low: number): PlistValue {
    if (low === REAL_FLOAT) {
      this.ensure(start, 4)
      return this.buffer.readFloatBE(start)
    }
    if (low === REAL_DOUBLE) {
      this.ensure(start, 8)
      return this.buffer.readDoubleBE(start)
    }
    throw new BinaryPlistError()
  }

  private decodeDate(marker: number, start: number): PlistValue {
    if (marker !== MARKER_DATE) {
      throw new BinaryPlistError()
    }
    this.ensure(start, 8)
    const seconds = this.buffer.readDoubleBE(start)
    return new Date(APPLE_EPOCH_MS + seconds * 1000)
  }

  private decodeData(start: number, low: number): PlistValue {
    const length = this.readCount(start, low)
    this.ensure(length.position, length.count)
    const slice = this.buffer.subarray(length.position, length.position + length.count)
    return new Uint8Array(slice)
  }

  private decodeAsciiString(start: number, low: number): PlistValue {
    const length = this.readCount(start, low)
    this.ensure(length.position, length.count)
    return this.buffer.toString('latin1', length.position, length.position + length.count)
  }

  private decodeUtf16String(start: number, low: number): PlistValue {
    const length = this.readCount(start, low)
    this.ensure(length.position, length.count * 2)
    const slice = this.buffer.subarray(length.position, length.position + length.count * 2)
    return Buffer.from(slice).swap16().toString('utf16le')
  }

  private decodeUid(start: number, low: number): PlistValue {
    const bytes = low + 1
    if (bytes > MAX_UID_BYTES) {
      throw new BinaryPlistError()
    }
    this.ensure(start, bytes)
    return readUnsigned(this.buffer, start, bytes)
  }

  private decodeArray(start: number, low: number, depth: number): PlistValue {
    const length = this.readCount(start, low)
    this.ensure(length.position, length.count * this.objectRefSize)
    const values: PlistValue[] = []
    for (let index = 0; index < length.count; index += 1) {
      const position = length.position + index * this.objectRefSize
      const ref = readUnsigned(this.buffer, position, this.objectRefSize)
      values.push(this.decodeRef(ref, depth + 1))
    }
    return values
  }

  private decodeDict(start: number, low: number, depth: number): PlistValue {
    const length = this.readCount(start, low)
    const block = length.count * this.objectRefSize
    this.ensure(length.position, block * 2)
    const valuesStart = length.position + block
    const result: PlistDict = Object.create(null)
    for (let index = 0; index < length.count; index += 1) {
      const keyPosition = length.position + index * this.objectRefSize
      const valuePosition = valuesStart + index * this.objectRefSize
      const keyRef = readUnsigned(this.buffer, keyPosition, this.objectRefSize)
      const valueRef = readUnsigned(this.buffer, valuePosition, this.objectRefSize)
      const key = this.decodeRef(keyRef, depth + 1)
      if (typeof key !== 'string') {
        throw new BinaryPlistError()
      }
      result[key] = this.decodeRef(valueRef, depth + 1)
    }
    return result
  }

  private readCount(start: number, low: number): { count: number; position: number } {
    if (low !== EXTENDED_COUNT) {
      return { count: low, position: start }
    }
    this.ensure(start, 1)
    const marker = this.buffer[start]
    if (marker >> 4 !== KIND_INT) {
      throw new BinaryPlistError()
    }
    const bytes = 1 << (marker & 0x0f)
    if (bytes > MAX_COUNT_BYTES) {
      throw new BinaryPlistError()
    }
    this.ensure(start + 1, bytes)
    const count = readUnsigned(this.buffer, start + 1, bytes)
    return { count, position: start + 1 + bytes }
  }
}
