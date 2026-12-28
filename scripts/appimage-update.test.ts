import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  APPIMAGE_RELEASE_NAME,
  APPIMAGE_UPDATE_INFORMATION,
  APPIMAGE_ZSZNC_NAME,
  assertAppImageUpdateFiles,
  ensureZsyncSha1,
  readAppImageUpdateInfo,
  writeAppImageUpdateInfo
} from './appimage-update.mjs'

const SECTION_HEADER_SIZE = 64

function sectionHeader(nameOffset: number, offset: number, size: number): Buffer {
  const header = Buffer.alloc(SECTION_HEADER_SIZE)
  header.writeUInt32LE(nameOffset, 0)
  header.writeBigUInt64LE(BigInt(offset), 24)
  header.writeBigUInt64LE(BigInt(size), 32)
  return header
}

function createElf(sectionName: string, sectionSize: number): Buffer {
  const names = Buffer.from(`\0.shstrtab\0${sectionName}\0`, 'utf8')
  const updateOffset = 64
  const namesOffset = updateOffset + sectionSize
  const tableOffset = namesOffset + names.length
  const file = Buffer.alloc(tableOffset + 3 * SECTION_HEADER_SIZE)
  const elf = file.subarray(0, 64)
  elf[0] = 0x7f
  elf[1] = 0x45
  elf[2] = 0x4c
  elf[3] = 0x46
  elf[4] = 2
  elf[5] = 1
  elf.writeBigUInt64LE(BigInt(tableOffset), 0x28)
  elf.writeUInt16LE(SECTION_HEADER_SIZE, 0x3a)
  elf.writeUInt16LE(3, 0x3c)
  elf.writeUInt16LE(1, 0x3e)
  names.copy(file, namesOffset)
  sectionHeader(1, namesOffset, names.length).copy(file, tableOffset + SECTION_HEADER_SIZE)
  sectionHeader(11, updateOffset, sectionSize).copy(file, tableOffset + 2 * SECTION_HEADER_SIZE)
  return file
}

function zsyncText(appImage: Buffer, digest?: string): string {
  const lines = [
    'zsync: 0.6.2',
    `Filename: ${APPIMAGE_RELEASE_NAME}`,
    'Blocksize: 2048',
    `Length: ${appImage.length}`,
    `URL: ${APPIMAGE_RELEASE_NAME}`
  ]
  if (digest) {
    lines.push(`SHA-1: ${digest}`)
  }
  return `${lines.join('\n')}\n\n`
}

describe('AppImage update information', () => {
  let dir: string

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-appimage-update-'))
  })

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('writes and reads the update string in the .upd_info section', () => {
    const appImage = path.join(dir, APPIMAGE_RELEASE_NAME)
    fs.writeFileSync(appImage, createElf('.upd_info', 1024))
    writeAppImageUpdateInfo(appImage)
    expect(readAppImageUpdateInfo(appImage)).toBe(APPIMAGE_UPDATE_INFORMATION)
    expect(fs.readFileSync(appImage).subarray(64 + APPIMAGE_UPDATE_INFORMATION.length, 64 + 1024).every((byte) => byte === 0)).toBe(true)
  })

  it('refuses a missing or too small .upd_info section', () => {
    const missing = path.join(dir, 'missing.AppImage')
    fs.writeFileSync(missing, createElf('.other', 1024))
    expect(() => writeAppImageUpdateInfo(missing)).toThrow('no .upd_info section')
    const small = path.join(dir, 'small.AppImage')
    fs.writeFileSync(small, createElf('.upd_info', 10))
    expect(() => writeAppImageUpdateInfo(small)).toThrow('too small')
  })

  it('adds the legacy SHA-1 header to a .zsync without one', () => {
    const appImage = path.join(dir, APPIMAGE_RELEASE_NAME)
    const zsync = path.join(dir, APPIMAGE_ZSZNC_NAME)
    const bytes = createElf('.upd_info', 1024)
    fs.writeFileSync(appImage, bytes)
    const body = Buffer.from([0, 1, 2, 3])
    fs.writeFileSync(zsync, Buffer.concat([Buffer.from(zsyncText(bytes)), body]))
    ensureZsyncSha1(zsync, appImage)
    const content = fs.readFileSync(zsync)
    const digest = createHash('sha1').update(bytes).digest('hex')
    expect(content.toString('utf8')).toContain(`SHA-1: ${digest}\n\n`)
    expect(content.subarray(content.length - body.length).equals(body)).toBe(true)
  })

  it('accepts matching AppImage and .zsync files', () => {
    const appImage = path.join(dir, APPIMAGE_RELEASE_NAME)
    const zsync = path.join(dir, APPIMAGE_ZSZNC_NAME)
    const bytes = createElf('.upd_info', 1024)
    fs.writeFileSync(appImage, bytes)
    writeAppImageUpdateInfo(appImage)
    const digest = createHash('sha1').update(fs.readFileSync(appImage)).digest('hex')
    fs.writeFileSync(zsync, zsyncText(fs.readFileSync(appImage), digest))
    expect(() => assertAppImageUpdateFiles(appImage, zsync)).not.toThrow()
  })

  it('refuses a .zsync with another name, length or checksum', () => {
    const appImage = path.join(dir, APPIMAGE_RELEASE_NAME)
    const zsync = path.join(dir, APPIMAGE_ZSZNC_NAME)
    fs.writeFileSync(appImage, createElf('.upd_info', 1024))
    writeAppImageUpdateInfo(appImage)
    const bytes = fs.readFileSync(appImage)
    const digest = createHash('sha1').update(bytes).digest('hex')
    fs.writeFileSync(zsync, zsyncText(bytes, digest).replace(`URL: ${APPIMAGE_RELEASE_NAME}`, 'URL: other.AppImage'))
    expect(() => assertAppImageUpdateFiles(appImage, zsync)).toThrow('does not point')
    fs.writeFileSync(zsync, zsyncText(bytes, digest).replace(`Length: ${bytes.length}`, `Length: ${bytes.length + 1}`))
    expect(() => assertAppImageUpdateFiles(appImage, zsync)).toThrow('Length')
    fs.writeFileSync(zsync, zsyncText(bytes, '0'.repeat(40)))
    expect(() => assertAppImageUpdateFiles(appImage, zsync)).toThrow('SHA-1')
  })
})
