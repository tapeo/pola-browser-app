import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readBuild, removeBuildRecord, writeBuildRecord } from './release-record.mjs'

const COMMIT = 'a'.repeat(40)

describe('release build record', () => {
  let outputDir: string
  let build: { outputDir: string; version: string; platform: 'linux'; publicKey: string }

  beforeEach(() => {
    outputDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-record-'))
    build = { outputDir, version: '1.2.0', platform: 'linux', publicKey: 'key' }
    fs.writeFileSync(path.join(outputDir, 'Pola-1.2.0-x64.deb'), 'deb')
    fs.writeFileSync(path.join(outputDir, 'Pola-1.2.0-x64.rpm'), 'rpm')
    fs.writeFileSync(path.join(outputDir, 'Pola-1.2.0-x64.AppImage'), 'appimage')
    fs.writeFileSync(path.join(outputDir, 'Pola-1.2.0-x64.AppImage.zsync'), 'zsync')
  })

  afterEach(() => {
    fs.rmSync(outputDir, { recursive: true, force: true })
  })

  it('gives back the files of a finished build of the same commit and key', () => {
    writeBuildRecord({ ...build, commit: COMMIT })
    const artifacts = readBuild({ ...build, commit: COMMIT })
    expect(Object.keys(artifacts)).toEqual(['deb', 'rpm', 'appImage', 'appImageZsync'])
    expect(artifacts.deb).toMatchObject({ name: 'Pola-1.2.0-x64.deb', size: 3 })
  })

  it('refuses another commit, another key, changed files and uncommitted builds', () => {
    writeBuildRecord({ ...build, commit: COMMIT })
    expect(() => readBuild({ ...build, commit: 'b'.repeat(40) })).toThrow('clean commit')
    expect(() => readBuild({ ...build, commit: COMMIT, publicKey: 'other' })).toThrow('another update key')
    fs.writeFileSync(path.join(outputDir, 'Pola-1.2.0-x64.rpm'), 'changed')
    expect(() => readBuild({ ...build, commit: COMMIT })).toThrow('changed after the build')
    writeBuildRecord({ ...build, commit: null })
    expect(() => readBuild({ ...build, commit: COMMIT })).toThrow('clean commit')
    removeBuildRecord(outputDir, '1.2.0', 'linux')
    expect(() => readBuild({ ...build, commit: COMMIT })).toThrow('no finished linux build')
  })
})
