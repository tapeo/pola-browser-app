const MAGIC = Buffer.from('mozLz40\0', 'latin1')
const HEADER_SIZE = 12
const MAX_DECODED_SIZE = 256 * 1024 * 1024

interface LengthResult {
  length: number
  cursor: number
}

function readLength(source: Buffer, cursor: number, nibble: number): LengthResult {
  let length = nibble
  let current = cursor
  if (nibble !== 15) {
    return { length, cursor: current }
  }
  while (true) {
    if (current >= source.length) {
      throw new Error('Truncated LZ4 length')
    }
    const byte = source[current]
    current += 1
    length += byte
    if (byte !== 255) {
      break
    }
  }
  return { length, cursor: current }
}

export function decodeMozLz4(input: Buffer): Buffer {
  if (input.length < HEADER_SIZE || !input.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new Error('Not a mozlz4 file')
  }
  const size = input.readUInt32LE(8)
  if (size > MAX_DECODED_SIZE) {
    throw new Error('mozlz4 file declares an oversized payload')
  }
  const source = input.subarray(HEADER_SIZE)
  const output = Buffer.alloc(size)
  let cursor = 0
  let written = 0
  while (cursor < source.length) {
    const token = source[cursor]
    cursor += 1
    const literals = readLength(source, cursor, token >> 4)
    cursor = literals.cursor
    if (cursor + literals.length > source.length) {
      throw new Error('Truncated LZ4 literals')
    }
    if (written + literals.length > size) {
      throw new Error('LZ4 output overrun')
    }
    source.copy(output, written, cursor, cursor + literals.length)
    cursor += literals.length
    written += literals.length
    if (cursor >= source.length) {
      break
    }
    if (cursor + 2 > source.length) {
      throw new Error('Truncated LZ4 offset')
    }
    const offset = source.readUInt16LE(cursor)
    cursor += 2
    if (offset === 0 || offset > written) {
      throw new Error('Invalid LZ4 offset')
    }
    const matchLength = readLength(source, cursor, token & 0x0f)
    cursor = matchLength.cursor
    const totalMatch = matchLength.length + 4
    if (written + totalMatch > size) {
      throw new Error('LZ4 output overrun')
    }
    for (let index = 0; index < totalMatch; index += 1) {
      output[written] = output[written - offset]
      written += 1
    }
  }
  if (written !== size) {
    throw new Error('LZ4 decoded size mismatch')
  }
  return output
}
