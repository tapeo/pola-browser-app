import { describe, expect, it } from 'vitest'

import { icoToPng } from './ico'

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

interface SyntheticIcon {
  width: number
  height: number
  bitCount: number
  pixels: number[][]
}

function buildIco(icon: SyntheticIcon): Buffer {
  const bytesPerPixel = icon.bitCount / 8
  const xorStride = Math.floor((icon.width * icon.bitCount + 31) / 32) * 4
  const maskStride = Math.ceil(icon.width / 32) * 4
  const dib = Buffer.alloc(40 + xorStride * icon.height + maskStride * icon.height)
  dib.writeUInt32LE(40, 0)
  dib.writeInt32LE(icon.width, 4)
  dib.writeInt32LE(icon.height * 2, 8)
  dib.writeUInt16LE(1, 12)
  dib.writeUInt16LE(icon.bitCount, 14)
  for (let y = 0; y < icon.height; y += 1) {
    const sourceRow = icon.height - 1 - y
    const rowOffset = 40 + sourceRow * xorStride
    for (let x = 0; x < icon.width; x += 1) {
      const pixel = icon.pixels[y * icon.width + x]
      const offset = rowOffset + x * bytesPerPixel
      if (bytesPerPixel === 4) {
        dib[offset] = pixel[2]
        dib[offset + 1] = pixel[1]
        dib[offset + 2] = pixel[0]
        dib[offset + 3] = pixel[3]
      } else {
        dib[offset] = pixel[2]
        dib[offset + 1] = pixel[1]
        dib[offset + 2] = pixel[0]
      }
    }
  }
  const header = Buffer.alloc(6 + 16)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(1, 4)
  header.writeUInt8(icon.width === 256 ? 0 : icon.width, 6)
  header.writeUInt8(icon.height === 256 ? 0 : icon.height, 7)
  header.writeUInt16LE(icon.bitCount, 12)
  header.writeUInt32LE(dib.length, 14)
  header.writeUInt32LE(22, 18)
  return Buffer.concat([header, dib])
}

function pngDimensions(png: Buffer): { width: number; height: number } {
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) }
}

describe('icoToPng', () => {
  it('converts a 32-bit bitmap icon to PNG', () => {
    const ico = buildIco({
      width: 2,
      height: 2,
      bitCount: 32,
      pixels: [
        [255, 0, 0, 255],
        [0, 255, 0, 255],
        [0, 0, 255, 255],
        [255, 255, 255, 0]
      ]
    })
    const png = icoToPng(ico)
    expect(png).not.toBeNull()
    if (!png) {
      return
    }
    expect(png.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)).toBe(true)
    expect(pngDimensions(png)).toEqual({ width: 2, height: 2 })
  })

  it('returns an embedded PNG payload as is', () => {
    const embedded = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')
    const ico = buildIco({ width: 1, height: 1, bitCount: 32, pixels: [[0, 0, 0, 0]] })
    const withPng = Buffer.concat([ico.subarray(0, 22), embedded])
    withPng.writeUInt32LE(embedded.length, 14)
    expect(icoToPng(withPng)).toEqual(embedded)
  })

  it('rejects buffers that are not icons', () => {
    expect(icoToPng(Buffer.from('not an icon'))).toBeNull()
  })
})
