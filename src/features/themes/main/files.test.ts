import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { GUIDE_FILE_NAME, SCHEMA_FILE_NAME, ensureThemesDir, scanThemes, uniqueFileName, uniqueUserThemeId, writeFileIfChanged } from './files'
import { MAX_FILE_BYTES } from './tokens'

describe('theme files', () => {
  let dir = ''

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-theme-files-'))
  })

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('scans only visible theme json files and keeps a stable signature', () => {
    fs.writeFileSync(path.join(dir, 'good.json'), '{"version":1}')
    fs.writeFileSync(path.join(dir, 'bad.json'), '{ nope')
    fs.writeFileSync(path.join(dir, '.hidden.json'), '{"version":1}')
    fs.writeFileSync(path.join(dir, SCHEMA_FILE_NAME), '{}')
    fs.writeFileSync(path.join(dir, GUIDE_FILE_NAME), '# Pola theme guide')
    fs.writeFileSync(path.join(dir, 'notes.txt'), 'hello')
    const first = scanThemes(dir)
    expect(first.files.map((file) => file.fileName)).toEqual(['bad.json', 'good.json'])
    expect(first.files[0].text).toBe('{ nope')
    expect(first.files[1].text).toBe('{"version":1}')
    const second = scanThemes(dir)
    expect(second.signature).toBe(first.signature)
  })

  it('reports oversized files as errors', () => {
    fs.writeFileSync(path.join(dir, 'big.json'), 'x'.repeat(MAX_FILE_BYTES + 1))
    const scan = scanThemes(dir)
    expect(scan.files.length).toBe(1)
    expect(scan.files[0].error).toBe('file is larger than 256 KiB')
    expect(scan.files[0].text).toBeNull()
  })

  it('gives reserved user files a unique id', () => {
    const reserved = new Set(['system', 'paper', 'slack'])
    expect(uniqueUserThemeId('my-theme', 'my-theme.json', reserved)).toBe('my-theme')
    expect(uniqueUserThemeId('paper', 'paper.json', reserved)).toBe('file:paper.json')
    expect(uniqueUserThemeId('slack', 'slack.json', reserved)).toBe('file:slack.json')
  })

  it('picks unique file names', () => {
    ensureThemesDir(dir)
    expect(uniqueFileName(dir, 'my-theme')).toBe('my-theme.json')
    fs.writeFileSync(path.join(dir, 'my-theme.json'), '{}')
    expect(uniqueFileName(dir, 'my-theme')).toBe('my-theme-2.json')
    fs.writeFileSync(path.join(dir, 'my-theme-2.json'), '{}')
    expect(uniqueFileName(dir, 'my-theme')).toBe('my-theme-3.json')
  })

  it('skips reserved ids when picking unique file names', () => {
    ensureThemesDir(dir)
    const reserved = new Set(['paper'])
    expect(uniqueFileName(dir, 'paper', reserved)).toBe('paper-2.json')
    fs.writeFileSync(path.join(dir, 'paper-2.json'), '{}')
    expect(uniqueFileName(dir, 'paper', reserved)).toBe('paper-3.json')
    expect(uniqueFileName(dir, 'my-theme', reserved)).toBe('my-theme.json')
  })

  it('writes the schema and the guide only when they change', () => {
    ensureThemesDir(dir)
    writeFileIfChanged(dir, SCHEMA_FILE_NAME, 'first')
    const schemaTarget = path.join(dir, SCHEMA_FILE_NAME)
    expect(fs.readFileSync(schemaTarget, 'utf8')).toBe('first')
    const schemaStat = fs.statSync(schemaTarget)
    writeFileIfChanged(dir, SCHEMA_FILE_NAME, 'first')
    expect(fs.statSync(schemaTarget).mtimeMs).toBe(schemaStat.mtimeMs)
    writeFileIfChanged(dir, SCHEMA_FILE_NAME, 'second')
    expect(fs.readFileSync(schemaTarget, 'utf8')).toBe('second')
    expect(fs.existsSync(`${schemaTarget}.tmp`)).toBe(false)
    writeFileIfChanged(dir, GUIDE_FILE_NAME, '# Pola theme guide\n')
    const guideTarget = path.join(dir, GUIDE_FILE_NAME)
    expect(fs.readFileSync(guideTarget, 'utf8')).toBe('# Pola theme guide\n')
    const guideStat = fs.statSync(guideTarget)
    writeFileIfChanged(dir, GUIDE_FILE_NAME, '# Pola theme guide\n')
    expect(fs.statSync(guideTarget).mtimeMs).toBe(guideStat.mtimeMs)
  })
})
