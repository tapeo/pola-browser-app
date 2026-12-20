import { describe, expect, it } from 'vitest'

import { BinaryPlistError, parseBinaryPlist, type PlistDict } from './bplist'

const FIXTURE_B64 =
  'YnBsaXN0MDDZAQIDBAUGBwgJCgsMFyssNDU1VGRhdGFUZGF0ZVRpbnRzVG1hbnlUbmFtZVZuZXN0ZWRUcmVhbFhzaGFyZWRfYVhzaGFyZWRfYkMAAQIzQceDtpKAAADVDQ4PEBESExQVFlJiMVJiMlJiNFJiOFNuZWcQBxEBLBIAARFwEwAAAAEqBfIAE//////////7rxAUGBkaGxwdHhIfICEiIyQlJicoKSoQABABEAIQAxAEEAUQBhAIEAkQChALEAwQDRAOEA8QEBAREBIQE1RQb2xh0i0uLzNUbGlzdFR0ZXh0pBkwMTIJCABpAEMAYQBmAOkAICYVACBl5WcsI0AMAAAAAAAAohkaAAgAGwAgACUAKgAvADQAOwBAAEkAUgBWAF8AagBtAHAAcwB2AHoAfAB/AIQAjQCWAK0ArwCxALMAtQC3ALkAuwC9AL8AwQDDAMUAxwDJAMsAzQDPANEA0wDYAN0A4gDnAOwA7QDuAO8BAgELAAAAAAAAAgEAAAAAAAAANgAAAAAAAAAAAAAAAAAAAQ4='

function encodeBinaryPlist(objects: Buffer[], offsets?: number[]): Buffer {
  const header = Buffer.from('bplist00', 'latin1')
  const offsetIntSize = 2
  const objectRefSize = 1
  let position = header.length
  const computed: number[] = []
  for (const object of objects) {
    computed.push(position)
    position += object.length
  }
  const offsetTableOffset = position
  const chosen = offsets ?? computed
  const table = Buffer.alloc(objects.length * offsetIntSize)
  for (let index = 0; index < chosen.length; index += 1) {
    table.writeUInt16BE(chosen[index], index * offsetIntSize)
  }
  const trailer = Buffer.alloc(32)
  trailer[6] = offsetIntSize
  trailer[7] = objectRefSize
  trailer.writeBigUInt64BE(BigInt(objects.length), 8)
  trailer.writeBigUInt64BE(0n, 16)
  trailer.writeBigUInt64BE(BigInt(offsetTableOffset), 24)
  return Buffer.concat([header, ...objects, table, trailer])
}

describe('binary plist parser', () => {
  it('parses a plistlib fixture with nested values, strings, numbers and shared objects', () => {
    const value = parseBinaryPlist(Buffer.from(FIXTURE_B64, 'base64'))
    const root = value as PlistDict
    expect(root.name).toBe('Pola')
    const nested = root.nested as PlistDict
    expect(nested.list).toEqual([1, true, false, null])
    expect(nested.text).toBe('Café ☕ 日本')
    expect(root.ints).toEqual({ b1: 7, b2: 300, b4: 70000, b8: 5000000000, neg: -5 })
    expect(root.real).toBe(3.5)
    expect(root.date).toBeInstanceOf(Date)
    expect((root.date as Date).toISOString()).toBe('2026-01-02T03:04:05.000Z')
    expect(Array.from(root.data as Uint8Array)).toEqual([0, 1, 2])
    expect(root.many).toEqual(Array.from({ length: 20 }, (_, index) => index))
    expect(root.shared_a).toEqual([1, 2])
    expect(root.shared_a).toBe(root.shared_b)
  })

  it('rejects bad magic, truncated buffers and an empty header', () => {
    const valid = encodeBinaryPlist([Buffer.from([0x08])])
    expect(parseBinaryPlist(valid)).toBe(false)
    const badMagic = Buffer.from(valid)
    badMagic[0] = 0x78
    expect(() => parseBinaryPlist(badMagic)).toThrow(BinaryPlistError)
    expect(() => parseBinaryPlist(valid.subarray(0, 20))).toThrow(BinaryPlistError)
    expect(() => parseBinaryPlist(Buffer.alloc(40))).toThrow(BinaryPlistError)
  })

  it('rejects offsets outside the object area and references outside the table', () => {
    const badOffset = encodeBinaryPlist([Buffer.from([0x08])], [500])
    expect(() => parseBinaryPlist(badOffset)).toThrow(BinaryPlistError)
    const badRef = encodeBinaryPlist([Buffer.from([0xa1, 0x05])])
    expect(() => parseBinaryPlist(badRef)).toThrow(BinaryPlistError)
  })

  it('rejects reference cycles and nesting beyond the depth limit', () => {
    const cycle = encodeBinaryPlist([Buffer.from([0xa1, 0x00])])
    expect(() => parseBinaryPlist(cycle)).toThrow(BinaryPlistError)
    const objects: Buffer[] = []
    const depth = 70
    for (let index = 0; index < depth; index += 1) {
      if (index === depth - 1) {
        objects.push(Buffer.from([0xa0]))
        continue
      }
      objects.push(Buffer.from([0xa1, index + 1]))
    }
    const deep = encodeBinaryPlist(objects)
    expect(() => parseBinaryPlist(deep)).toThrow(BinaryPlistError)
  })
})
