import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { prepareThemeImport, slugifyThemeName, writeImportedTheme } from './import'
import type { PreparedThemeImport } from './import'
import { MAX_FILE_BYTES } from './tokens'

function preparedFrom(text: string): PreparedThemeImport {
  const prepared = prepareThemeImport(text)
  if (!prepared.ok) {
    throw new Error(`unexpected issues: ${prepared.issues.join(', ')}`)
  }
  return prepared
}

describe('theme import', () => {
  let dir = ''
  const reserved = new Set(['system', 'paper'])

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-theme-import-'))
  })

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('turns a theme name into a valid id', () => {
    expect(slugifyThemeName('Café Noir')).toBe('cafe-noir')
    expect(slugifyThemeName('  My   Theme!  ')).toBe('my-theme')
    expect(slugifyThemeName('★★★★')).toBe('my-theme')
    expect(slugifyThemeName('a'.repeat(60))).toBe('a'.repeat(40))
    expect(slugifyThemeName('--hello--')).toBe('hello')
  })

  it('rejects empty, oversized, invalid or broken themes', () => {
    const empty = prepareThemeImport('   ')
    expect(empty.ok).toBe(false)
    if (!empty.ok) {
      expect(empty.issues).toEqual(['Paste a theme JSON first'])
    }
    const oversized = prepareThemeImport('x'.repeat(MAX_FILE_BYTES + 1))
    expect(oversized.ok).toBe(false)
    if (!oversized.ok) {
      expect(oversized.issues[0]).toContain('256 KiB')
    }
    const broken = prepareThemeImport('{ nope')
    expect(broken.ok).toBe(false)
    if (!broken.ok) {
      expect(broken.issues[0].startsWith('JSON is not valid:')).toBe(true)
      expect(broken.issues[0].length).toBeGreaterThan('JSON is not valid:'.length)
    }
    const array = prepareThemeImport('[1]')
    expect(array.ok).toBe(false)
    if (!array.ok) {
      expect(array.issues).toEqual(['theme root must be an object'])
    }
    const wrongVersion = prepareThemeImport('{"version":2}')
    expect(wrongVersion.ok).toBe(false)
    if (!wrongVersion.ok) {
      expect(wrongVersion.issues).toEqual(['version must be 1'])
    }
  })

  it('adds version 1 when missing and keeps warnings non blocking', () => {
    const added = preparedFrom('{"name":"Simple theme","base":{"accent":"#ff0000"}}')
    expect(added.name).toBe('Simple theme')
    expect(added.baseId).toBe('simple-theme')
    expect(added.raw.version).toBe(1)
    expect(added.warnings).toEqual([])
    const warned = prepareThemeImport('{"version":1,"name":"Warn","colors":{"accent":"nope"}}')
    expect(warned.ok).toBe(true)
    if (warned.ok) {
      expect(warned.warnings.length).toBe(1)
      expect(warned.warnings[0]).toContain('accent')
    }
  })

  it('reports hasCss for string and array css', () => {
    const withString = preparedFrom('{"version":1,"name":"String CSS","css":"a { color: red; }"}')
    expect(withString.hasCss).toBe(true)
    const withArray = preparedFrom('{"version":1,"name":"Array CSS","css":["a {", "  color: red;", "}"]}')
    expect(withArray.hasCss).toBe(true)
    expect(withArray.warnings).toEqual([])
    const without = preparedFrom('{"version":1,"name":"No CSS"}')
    expect(without.hasCss).toBe(false)
    const blank = preparedFrom('{"version":1,"name":"Blank CSS","css":[]}')
    expect(blank.hasCss).toBe(false)
    const result = writeImportedTheme(dir, withArray, 'ask', reserved)
    expect(result.status).toBe('added')
    if (result.status === 'added') {
      expect(result.hasCss).toBe(true)
    }
    const written = JSON.parse(fs.readFileSync(path.join(dir, 'array-css.json'), 'utf8')) as { css: unknown }
    expect(Array.isArray(written.css)).toBe(true)
  })

  it('writes the pasted object unchanged, keeping unknown keys and version order', () => {
    const prepared = preparedFrom('{"custom":true,"name":"Pasted"}')
    const result = writeImportedTheme(dir, prepared, 'ask', reserved)
    expect(result.status).toBe('added')
    if (result.status === 'added') {
      expect(result.fileName).toBe('pasted.json')
      expect(result.replaced).toBe(false)
    }
    const text = fs.readFileSync(path.join(dir, 'pasted.json'), 'utf8')
    expect(text.startsWith('{\n  "version": 1,')).toBe(true)
    const parsed = JSON.parse(text) as Record<string, unknown>
    expect(parsed.custom).toBe(true)
    expect(parsed.version).toBe(1)
  })

  it('renames reserved ids without asking', () => {
    const prepared = preparedFrom('{"version":1,"name":"Paper"}')
    const result = writeImportedTheme(dir, prepared, 'ask', reserved)
    expect(result.status).toBe('added')
    if (result.status === 'added') {
      expect(result.fileName).toBe('paper-2.json')
      expect(result.id).toBe('paper-2')
    }
  })

  it('asks before replacing an existing user theme, then replaces or keeps both', () => {
    fs.writeFileSync(path.join(dir, 'ocean.json'), '{"version":1,"name":"Ocean"}')
    const prepared = preparedFrom('{"version":1,"name":"Ocean","base":{"accent":"#00ff00"}}')
    const conflict = writeImportedTheme(dir, prepared, 'ask', reserved)
    expect(conflict.status).toBe('conflict')
    if (conflict.status === 'conflict') {
      expect(conflict.fileName).toBe('ocean.json')
      expect(conflict.name).toBe('Ocean')
    }
    expect(fs.readFileSync(path.join(dir, 'ocean.json'), 'utf8')).toBe('{"version":1,"name":"Ocean"}')

    const kept = writeImportedTheme(dir, prepared, 'keepBoth', reserved)
    expect(kept.status).toBe('added')
    if (kept.status === 'added') {
      expect(kept.fileName).toBe('ocean-2.json')
      expect(kept.replaced).toBe(false)
    }

    const replaced = writeImportedTheme(dir, prepared, 'replace', reserved)
    expect(replaced.status).toBe('added')
    if (replaced.status === 'added') {
      expect(replaced.fileName).toBe('ocean.json')
      expect(replaced.replaced).toBe(true)
    }
    const written = JSON.parse(fs.readFileSync(path.join(dir, 'ocean.json'), 'utf8')) as {
      base?: { accent?: string }
    }
    expect(written.base?.accent).toBe('#00ff00')
  })

  it('stops at 100 theme files but still allows replacing one of them', () => {
    for (let index = 0; index < 100; index += 1) {
      fs.writeFileSync(path.join(dir, `theme-${index}.json`), '{"version":1}')
    }
    fs.renameSync(path.join(dir, 'theme-0.json'), path.join(dir, 'ocean.json'))
    const prepared = preparedFrom('{"version":1,"name":"Ocean"}')
    const refused = writeImportedTheme(dir, prepared, 'keepBoth', reserved)
    expect(refused.status).toBe('invalid')
    if (refused.status === 'invalid') {
      expect(refused.issues[0]).toContain('100 themes')
    }
    const fresh = preparedFrom('{"version":1,"name":"Fresh"}')
    const freshRefused = writeImportedTheme(dir, fresh, 'ask', reserved)
    expect(freshRefused.status).toBe('invalid')
    const replaced = writeImportedTheme(dir, prepared, 'replace', reserved)
    expect(replaced.status).toBe('added')
    if (replaced.status === 'added') {
      expect(replaced.replaced).toBe(true)
    }
  })
})
