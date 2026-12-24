import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { ThemeImportConflictMode, ThemeImportResult, ThemeSummary } from '@/shared/common/types'

import { writeImportedTheme } from './import'
import type { PreparedThemeImport } from './import'
import type { InstallFileResult } from './link-fetch'
import { ThemeLinkRequests } from './link-request'
import type { ParsedTheme } from './parse'

const THEME = { version: 1, name: 'Fjord', base: { background: '#eceff4', foreground: '#2e3440', accent: '#4c6a92' } }

function installFile(theme: Record<string, unknown> | undefined, source: 'builtin' | 'community' = 'community'): InstallFileResult {
  return { ok: true, file: { version: 1, id: 'fjord', name: 'Fjord', author: 'Pola', source, ...(theme ? { theme } : {}) } }
}

function summaryOf(theme: ParsedTheme): ThemeSummary {
  return {
    id: theme.id,
    name: theme.name,
    source: 'user',
    appearance: theme.appearance,
    supports: ['light'],
    status: 'ok',
    issues: [],
    swatches: { light: [], dark: [] },
    preview: {},
    hasCss: theme.css.trim() !== ''
  }
}

describe('ThemeLinkRequests', () => {
  let dir = ''
  let selected: string[] = []
  let settingsOpened = 0
  let notified = 0
  let answer: InstallFileResult
  let builtinIds = new Set<string>()

  function build(): ThemeLinkRequests {
    return new ThemeLinkRequests({
      themesDir: () => dir,
      reservedIds: () => new Set(['system', 'haze']),
      builtinSummary: (id) => (builtinIds.has(id) ? { ...summaryOf({ id, name: id, appearance: 'system', css: '' } as ParsedTheme), source: 'builtin' } : null),
      userThemeFiles: () => fs.readdirSync(dir).filter((name) => name.endsWith('.json')),
      summarize: summaryOf,
      openSettings: () => {
        settingsOpened += 1
      },
      notify: () => {
        notified += 1
      },
      selectTheme: (id) => {
        selected.push(id)
      },
      writeTheme: (prepared: PreparedThemeImport, onConflict: ThemeImportConflictMode): ThemeImportResult => {
        const result = writeImportedTheme(dir, prepared, onConflict, new Set(['system', 'haze']))
        if (result.status === 'added') {
          selected.push(result.id)
        }
        return result
      },
      fetchInstall: () => Promise.resolve(answer),
      origin: () => 'https://example.test'
    })
  }

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-theme-link-'))
    selected = []
    settingsOpened = 0
    notified = 0
    builtinIds = new Set()
    answer = installFile(THEME)
  })

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('shows the theme, then writes one file named after the gallery id on confirmation', async () => {
    const requests = build()
    const opening = requests.open('fjord')
    expect(requests.view()).toEqual({ status: 'loading', id: 'fjord' })
    expect(settingsOpened).toBe(1)
    await opening
    const view = requests.view()
    expect(view).toMatchObject({ status: 'ready', id: 'fjord', name: 'Fjord', author: 'Pola', builtin: false, installed: false, conflictFile: null })
    expect(fs.readdirSync(dir)).toEqual([])
    const result = requests.apply(undefined)
    expect(result).toMatchObject({ status: 'added', id: 'fjord', fileName: 'fjord.json' })
    expect(fs.readdirSync(dir)).toEqual(['fjord.json'])
    expect(selected).toEqual(['fjord'])
    expect(requests.view()).toBeNull()
  })

  it('does not write a copy when the same theme is already saved, even under another name', async () => {
    fs.writeFileSync(path.join(dir, 'fjord-2.json'), `${JSON.stringify(THEME, null, 2)}\n`)
    const requests = build()
    await requests.open('fjord')
    expect(requests.view()).toMatchObject({ status: 'ready', installed: true, conflictFile: null })
    requests.apply(undefined)
    expect(fs.readdirSync(dir)).toEqual(['fjord-2.json'])
    expect(selected).toEqual(['fjord-2'])
  })

  it('writes the theme again when the saved copy was removed before the click', async () => {
    fs.writeFileSync(path.join(dir, 'mine.json'), JSON.stringify(THEME))
    const requests = build()
    await requests.open('fjord')
    fs.rmSync(path.join(dir, 'mine.json'))
    expect(requests.apply(undefined)).toMatchObject({ status: 'added', id: 'fjord' })
    expect(fs.readdirSync(dir)).toEqual(['fjord.json'])
    expect(selected).toEqual(['fjord'])
  })

  it('reports a different file with the same name before any click and honors Replace and Keep both', async () => {
    fs.writeFileSync(path.join(dir, 'fjord.json'), '{"version":1,"name":"Mine"}\n')
    const requests = build()
    await requests.open('fjord')
    expect(requests.view()).toMatchObject({ status: 'ready', conflictFile: 'fjord.json' })
    expect(requests.apply(undefined)).toMatchObject({ status: 'conflict', fileName: 'fjord.json' })
    expect(requests.view()).not.toBeNull()
    expect(requests.apply('keepBoth')).toMatchObject({ status: 'added', fileName: 'fjord-2.json' })
    expect(fs.readdirSync(dir).sort()).toEqual(['fjord-2.json', 'fjord.json'])

    fs.rmSync(path.join(dir, 'fjord-2.json'))
    await requests.open('fjord')
    expect(requests.apply('replace')).toMatchObject({ status: 'added', replaced: true })
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'fjord.json'), 'utf8')).name).toBe('Fjord')
  })

  it('selects a theme built into this version without using the network', async () => {
    builtinIds = new Set(['haze'])
    answer = { ok: false, kind: 'offline' }
    const requests = build()
    await requests.open('haze')
    expect(requests.view()).toMatchObject({ status: 'ready', builtin: true, author: null })
    requests.apply(undefined)
    expect(selected).toEqual(['haze'])
    expect(fs.readdirSync(dir)).toEqual([])
  })

  it('asks to update for a built-in theme this version does not have', async () => {
    answer = installFile(undefined, 'builtin')
    const requests = build()
    await requests.open('fjord')
    expect(requests.view()).toEqual({ status: 'error', id: 'fjord', kind: 'unsupported' })
  })

  it('shows network and not-found errors, and a theme the app cannot read as unsupported', async () => {
    const requests = build()
    answer = { ok: false, kind: 'offline' }
    await requests.open('fjord')
    expect(requests.view()).toEqual({ status: 'error', id: 'fjord', kind: 'offline' })
    answer = { ok: false, kind: 'not-found' }
    await requests.open('fjord')
    expect(requests.view()).toEqual({ status: 'error', id: 'fjord', kind: 'not-found' })
    answer = installFile({ version: 7 })
    await requests.open('fjord')
    expect(requests.view()).toEqual({ status: 'error', id: 'fjord', kind: 'unsupported' })
    expect(fs.readdirSync(dir)).toEqual([])
  })

  it('ignores an invalid id, a late answer after a new request and a cancelled request', async () => {
    const requests = build()
    await requests.open('../etc')
    expect(requests.view()).toBeNull()
    expect(settingsOpened).toBe(0)

    const first = requests.open('fjord')
    answer = installFile({ ...THEME, name: 'Second' })
    await requests.open('fjord')
    await first
    expect(requests.view()).toMatchObject({ status: 'ready', name: 'Second' })

    const third = requests.open('fjord')
    requests.cancel()
    await third
    expect(requests.view()).toBeNull()
    expect(requests.apply(undefined)).toMatchObject({ status: 'invalid' })
    expect(notified).toBeGreaterThan(0)
  })

  it('never applies a theme that is still loading', async () => {
    const requests = build()
    const opening = requests.open('fjord')
    expect(requests.apply(undefined)).toMatchObject({ status: 'invalid' })
    await opening
    expect(fs.readdirSync(dir)).toEqual([])
  })
})
