import { describe, expect, it } from 'vitest'

import { decodeMozLz4 } from './mozlz4'

function literalBlock(payload: Buffer): Buffer {
  const parts: number[] = []
  if (payload.length < 15) {
    parts.push(payload.length << 4)
  } else {
    parts.push(15 << 4)
    let remaining = payload.length - 15
    while (remaining >= 255) {
      parts.push(255)
      remaining -= 255
    }
    parts.push(remaining)
  }
  for (const byte of payload) {
    parts.push(byte)
  }
  return Buffer.from(parts)
}

function wrap(payload: Buffer, block?: Buffer): Buffer {
  const header = Buffer.alloc(12)
  Buffer.from('mozLz40\0', 'latin1').copy(header, 0)
  header.writeUInt32LE(payload.length, 8)
  if (block) {
    return Buffer.concat([header, block])
  }
  return Buffer.concat([header, literalBlock(payload)])
}

describe('mozlz4 decoder', () => {
  it('decodes short and extended literal payloads', () => {
    const small = Buffer.from('{"a":1}')
    expect(decodeMozLz4(wrap(small)).toString('utf8')).toBe('{"a":1}')

    const long = Buffer.from('x'.repeat(40))
    expect(decodeMozLz4(wrap(long)).equals(long)).toBe(true)
  })

  it('decodes overlapping matches byte by byte', () => {
    const block = Buffer.from([0x32, 0x61, 0x62, 0x63, 0x03, 0x00, 0x00])
    const payload = Buffer.from('abcabcabc')
    expect(decodeMozLz4(wrap(payload, block)).toString('utf8')).toBe('abcabcabc')
  })

  it('rejects bad input and oversized payloads', () => {
    expect(() => decodeMozLz4(Buffer.from('not mozlz4'))).toThrow()
    const oversizedHeader = Buffer.alloc(12)
    Buffer.from('mozLz40\0', 'latin1').copy(oversizedHeader, 0)
    oversizedHeader.writeUInt32LE(256 * 1024 * 1024 + 1, 8)
    expect(() => decodeMozLz4(oversizedHeader)).toThrow()
    const truncated = wrap(Buffer.from('abc'), Buffer.from([0x30, 0x61]))
    expect(() => decodeMozLz4(truncated)).toThrow()
    const mismatch = wrap(Buffer.from('abc'), Buffer.from([0x20, 0x61, 0x62]))
    expect(() => decodeMozLz4(mismatch)).toThrow()
  })
})
