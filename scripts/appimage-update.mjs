import fs from 'node:fs'
import { createHash } from 'node:crypto'

export const APPIMAGE_RELEASE_NAME = 'Pola-x64.AppImage'
export const APPIMAGE_ZSZNC_NAME = 'Pola-x64.AppImage.zsync'
export const APPIMAGE_UPDATE_INFORMATION = `gh-releases-zsync|tapeo|pola-browser-app|latest|${APPIMAGE_ZSZNC_NAME}`

const ELF_MAGIC = Buffer.from([0x7f, 0x45, 0x4c, 0x46])
const ELF_HEADER_SIZE = 64
const ELF_CLASS_64 = 2
const ELF_LITTLE_ENDIAN = 1
const SECTION_HEADER_SIZE = 64
const UPDATE_SECTION = '.upd_info'

function readExact(fd, position, length) {
  const buffer = Buffer.alloc(length)
  const bytesRead = fs.readSync(fd, buffer, 0, length, position)
  if (bytesRead !== length) {
    throw new Error('the AppImage is truncated')
  }
  return buffer
}

function readSectionHeader(fd, position) {
  const header = readExact(fd, position, SECTION_HEADER_SIZE)
  return {
    nameOffset: header.readUInt32LE(0),
    offset: Number(header.readBigUInt64LE(24)),
    size: Number(header.readBigUInt64LE(32))
  }
}

function sectionName(names, nameOffset) {
  const end = names.indexOf(0, nameOffset)
  const nameEnd = end === -1 ? names.length : end
  return names.subarray(nameOffset, nameEnd).toString('utf8')
}

function findSection(fd, wantedName) {
  const elf = readExact(fd, 0, ELF_HEADER_SIZE)
  if (!elf.subarray(0, 4).equals(ELF_MAGIC)) {
    throw new Error('the AppImage is not an ELF file')
  }
  if (elf[4] !== ELF_CLASS_64 || elf[5] !== ELF_LITTLE_ENDIAN) {
    throw new Error('the AppImage has an unsupported ELF format')
  }
  const sectionTableOffset = Number(elf.readBigUInt64LE(0x28))
  const sectionEntrySize = elf.readUInt16LE(0x3a)
  const sectionCount = elf.readUInt16LE(0x3c)
  const namesIndex = elf.readUInt16LE(0x3e)
  if (sectionEntrySize !== SECTION_HEADER_SIZE || sectionCount === 0 || namesIndex >= sectionCount) {
    throw new Error('the AppImage has an unsupported ELF section table')
  }
  const namesHeader = readSectionHeader(fd, sectionTableOffset + namesIndex * sectionEntrySize)
  const names = readExact(fd, namesHeader.offset, namesHeader.size)
  for (let index = 0; index < sectionCount; index += 1) {
    const header = readSectionHeader(fd, sectionTableOffset + index * sectionEntrySize)
    if (sectionName(names, header.nameOffset) === wantedName) {
      return header
    }
  }
  throw new Error(`the AppImage has no ${wantedName} section`)
}

export function readAppImageUpdateInfo(filePath) {
  const fd = fs.openSync(filePath, 'r')
  try {
    const section = findSection(fd, UPDATE_SECTION)
    const data = readExact(fd, section.offset, section.size)
    const terminator = data.indexOf(0)
    const end = terminator === -1 ? data.length : terminator
    return data.subarray(0, end).toString('utf8')
  } finally {
    fs.closeSync(fd)
  }
}

export function writeAppImageUpdateInfo(filePath, information = APPIMAGE_UPDATE_INFORMATION) {
  const payload = Buffer.from(information, 'utf8')
  const fd = fs.openSync(filePath, 'r+')
  try {
    const section = findSection(fd, UPDATE_SECTION)
    if (payload.length + 1 > section.size) {
      throw new Error(`the AppImage ${UPDATE_SECTION} section is too small: ${section.size} bytes`)
    }
    const bytes = Buffer.alloc(section.size)
    payload.copy(bytes)
    const written = fs.writeSync(fd, bytes, 0, bytes.length, section.offset)
    if (written !== bytes.length) {
      throw new Error(`could not write the AppImage ${UPDATE_SECTION} section`)
    }
  } finally {
    fs.closeSync(fd)
  }
}

function readZsync(filePath) {
  const buffer = fs.readFileSync(filePath)
  const headers = {}
  let lineStart = 0
  for (;;) {
    const newline = buffer.indexOf(0x0a, lineStart)
    if (newline === -1) {
      throw new Error('the .zsync file has no header terminator')
    }
    const lineEnd = newline > lineStart && buffer[newline - 1] === 0x0d ? newline - 1 : newline
    const line = buffer.subarray(lineStart, lineEnd).toString('utf8')
    if (line === '') {
      return { buffer, headers, blankLineOffset: lineStart }
    }
    const colon = line.indexOf(':')
    if (colon <= 0) {
      throw new Error(`the .zsync header is malformed: ${line}`)
    }
    headers[line.slice(0, colon)] = line.slice(colon + 1).trimStart()
    lineStart = newline + 1
  }
}

export function ensureZsyncSha1(zsyncPath, appImagePath) {
  const zsync = readZsync(zsyncPath)
  if (Object.hasOwn(zsync.headers, 'SHA-1')) {
    return
  }
  const digest = createHash('sha1').update(fs.readFileSync(appImagePath)).digest('hex')
  const line = Buffer.from(`SHA-1: ${digest}\n`, 'utf8')
  const updated = Buffer.concat([
    zsync.buffer.subarray(0, zsync.blankLineOffset),
    line,
    zsync.buffer.subarray(zsync.blankLineOffset)
  ])
  fs.writeFileSync(zsyncPath, updated)
}

export function assertAppImageUpdateFiles(appImagePath, zsyncPath) {
  const information = readAppImageUpdateInfo(appImagePath)
  if (information !== APPIMAGE_UPDATE_INFORMATION) {
    throw new Error(`the AppImage update information is "${information}", expected "${APPIMAGE_UPDATE_INFORMATION}"`)
  }
  const { headers } = readZsync(zsyncPath)
  if (headers.Filename !== APPIMAGE_RELEASE_NAME || headers.URL !== APPIMAGE_RELEASE_NAME) {
    throw new Error(`the .zsync file does not point to ${APPIMAGE_RELEASE_NAME}`)
  }
  const bytes = fs.readFileSync(appImagePath)
  if (Number(headers.Length) !== bytes.length) {
    throw new Error(`the .zsync Length does not match the AppImage`)
  }
  const digest = createHash('sha1').update(bytes).digest('hex')
  if ((headers['SHA-1'] ?? '').toLowerCase() !== digest) {
    throw new Error('the .zsync SHA-1 does not match the AppImage')
  }
}
