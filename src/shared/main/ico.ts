import { deflateSync } from 'node:zlib'

interface IconEntry {
  width: number
  height: number
  bitCount: number
  offset: number
  size: number
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

function readEntry(buffer: Buffer, index: number): IconEntry | null {
  const base = 6 + index * 16
  if (base + 16 > buffer.length) {
    return null
  }
  const widthByte = buffer.readUInt8(base)
  const heightByte = buffer.readUInt8(base + 1)
  const width = widthByte === 0 ? 256 : widthByte
  const height = heightByte === 0 ? 256 : heightByte
  const bitCount = buffer.readUInt16LE(base + 6)
  const size = buffer.readUInt32LE(base + 8)
  const offset = buffer.readUInt32LE(base + 12)
  if (size === 0 || offset + size > buffer.length) {
    return null
  }
  return { width, height, bitCount, offset, size }
}

function pickEntry(buffer: Buffer): IconEntry | null {
  const count = buffer.readUInt16LE(4)
  let best: IconEntry | null = null
  for (let index = 0; index < count; index += 1) {
    const entry = readEntry(buffer, index)
    if (!entry) {
      continue
    }
    if (!best) {
      best = entry
      continue
    }
    const entryArea = entry.width * entry.height
    const bestArea = best.width * best.height
    if (entryArea > bestArea) {
      best = entry
      continue
    }
    if (entryArea === bestArea && entry.bitCount > best.bitCount) {
      best = entry
    }
  }
  return best
}

interface DibHeader {
  width: number
  height: number
  bitCount: number
  paletteEntries: number
  pixelOffset: number
}

function parseDibHeader(data: Buffer): DibHeader | null {
  if (data.length < 40) {
    return null
  }
  const headerSize = data.readUInt32LE(0)
  if (headerSize < 40 || headerSize > data.length) {
    return null
  }
  const width = data.readInt32LE(4)
  const heightField = data.readInt32LE(8)
  const bitCount = data.readUInt16LE(14)
  const compression = data.readUInt32LE(16)
  const colorUsed = data.readUInt32LE(32)
  if (width <= 0 || heightField === 0 || compression !== 0) {
    return null
  }
  if (bitCount !== 32 && bitCount !== 24 && bitCount !== 8) {
    return null
  }
  const height = Math.abs(heightField) / 2
  if (!Number.isInteger(height) || height <= 0) {
    return null
  }
  let paletteEntries = 0
  if (bitCount === 8) {
    paletteEntries = colorUsed === 0 ? 256 : colorUsed
  }
  return {
    width,
    height,
    bitCount,
    paletteEntries,
    pixelOffset: headerSize + paletteEntries * 4
  }
}

function maskBit(mask: Buffer, maskStride: number, height: number, x: number, y: number): boolean {
  const row = height - 1 - y
  const byteIndex = row * maskStride + (x >> 3)
  if (byteIndex >= mask.length) {
    return false
  }
  return (mask[byteIndex] & (0x80 >> (x & 7))) !== 0
}

function dibToRgba(data: Buffer): { width: number; height: number; pixels: Buffer } | null {
  const header = parseDibHeader(data)
  if (!header) {
    return null
  }
  const { width, height, bitCount, paletteEntries, pixelOffset } = header
  const xorStride = Math.floor((width * bitCount + 31) / 32) * 4
  const xorEnd = pixelOffset + xorStride * height
  if (pixelOffset > data.length || xorEnd > data.length) {
    return null
  }
  const maskStride = Math.ceil(width / 32) * 4
  const mask = data.subarray(xorEnd, Math.min(data.length, xorEnd + maskStride * height))
  const pixels = Buffer.alloc(width * height * 4)
  let hasAlpha = false
  for (let y = 0; y < height; y += 1) {
    const sourceRow = height - 1 - y
    const rowStart = pixelOffset + sourceRow * xorStride
    for (let x = 0; x < width; x += 1) {
      const target = (y * width + x) * 4
      let red = 0
      let green = 0
      let blue = 0
      let alpha = 255
      if (bitCount === 32) {
        const offset = rowStart + x * 4
        blue = data[offset]
        green = data[offset + 1]
        red = data[offset + 2]
        alpha = data[offset + 3]
        if (alpha !== 0) {
          hasAlpha = true
        }
      } else if (bitCount === 24) {
        const offset = rowStart + x * 3
        blue = data[offset]
        green = data[offset + 1]
        red = data[offset + 2]
      } else {
        const paletteIndex = data[rowStart + x]
        if (paletteIndex >= paletteEntries) {
          return null
        }
        const paletteOffset = data.readUInt32LE(0) + paletteIndex * 4
        if (paletteOffset + 4 > data.length) {
          return null
        }
        blue = data[paletteOffset]
        green = data[paletteOffset + 1]
        red = data[paletteOffset + 2]
      }
      pixels[target] = red
      pixels[target + 1] = green
      pixels[target + 2] = blue
      pixels[target + 3] = 255
      if (bitCount === 32) {
        pixels[target + 3] = alpha
      }
    }
  }
  if (bitCount !== 32 || !hasAlpha) {
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const target = (y * width + x) * 4
        if (maskBit(mask, maskStride, height, x, y)) {
          pixels[target + 3] = 0
        } else {
          pixels[target + 3] = 255
        }
      }
    }
  }
  return { width, height, pixels }
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let index = 0; index < 256; index += 1) {
    let value = index
    for (let bit = 0; bit < 8; bit += 1) {
      if ((value & 1) === 1) {
        value = 0xedb88320 ^ (value >>> 1)
      } else {
        value = value >>> 1
      }
    }
    table[index] = value >>> 0
  }
  return table
})()

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff
  for (let index = 0; index < buffer.length; index += 1) {
    crc = CRC_TABLE[(crc ^ buffer[index]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function pngChunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length, 0)
  const typeBuffer = Buffer.from(type, 'ascii')
  const checksum = Buffer.alloc(4)
  checksum.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0)
  return Buffer.concat([length, typeBuffer, data, checksum])
}

function encodePng(width: number, height: number, pixels: Buffer): Buffer {
  const rowSize = width * 4
  const raw = Buffer.alloc((rowSize + 1) * height)
  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * (rowSize + 1)
    raw[rowOffset] = 0
    pixels.copy(raw, rowOffset + 1, y * rowSize, (y + 1) * rowSize)
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 6
  header[10] = 0
  header[11] = 0
  header[12] = 0
  return Buffer.concat([
    PNG_SIGNATURE,
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0))
  ])
}

export function icoToPng(buffer: Buffer): Buffer | null {
  if (buffer.length < 6) {
    return null
  }
  if (buffer.readUInt16LE(0) !== 0 || buffer.readUInt16LE(2) !== 1) {
    return null
  }
  const entry = pickEntry(buffer)
  if (!entry) {
    return null
  }
  const image = buffer.subarray(entry.offset, entry.offset + entry.size)
  if (image.length >= PNG_SIGNATURE.length && image.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
    return Buffer.from(image)
  }
  const decoded = dibToRgba(image)
  if (!decoded) {
    return null
  }
  return encodePng(decoded.width, decoded.height, decoded.pixels)
}
