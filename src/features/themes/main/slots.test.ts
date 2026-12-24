import { describe, expect, it } from 'vitest'

import { SYSTEM_THEME, getBuiltinThemes } from './builtins'
import { createErrorTheme, parseThemeObject } from './parse'
import type { ParsedTheme } from './parse'
import { DEFAULT_THEMES_SLICE, currentThemeId, legacySelection, migrateThemesSlice, modeAfterSelection, pickSlotTheme, selectionAfterRemoval } from './slots'

function findBuiltin(id: string): ParsedTheme {
  const theme = getBuiltinThemes().find((item) => item.id === id)
  if (!theme) {
    throw new Error(`missing built-in ${id}`)
  }
  return theme
}

describe('pickSlotTheme', () => {
  it('returns the listed theme when compatible with the slot', () => {
    const terminalPaper = findBuiltin('terminal-paper')
    const pick = pickSlotTheme('terminal-paper', 'light', () => terminalPaper, new Map())
    expect(pick.theme).toBe(terminalPaper)
    expect(pick.status).toBe('ok')
    expect(pickSlotTheme('system', 'dark', () => null, new Map()).theme).toBe(SYSTEM_THEME)
  })

  it('falls back to system when the id is missing', () => {
    const pick = pickSlotTheme('ghost', 'light', () => null, new Map())
    expect(pick.theme).toBe(SYSTEM_THEME)
    expect(pick.status).toBe('missing')
  })

  it('falls back to system when the theme does not support the slot', () => {
    const lightOnly = parseThemeObject('light-only', { version: 1, appearance: 'light', base: { accent: '#112233' } }, 'user')
    const pick = pickSlotTheme('light-only', 'dark', () => lightOnly, new Map())
    expect(pick.theme).toBe(SYSTEM_THEME)
    expect(pick.status).toBe('unsupported')
  })

  it('uses the cached theme while the file is in error and compatible', () => {
    const valid = parseThemeObject('broken', { version: 1, appearance: 'light', base: { accent: '#112233' } }, 'user')
    const broken = createErrorTheme('broken', 'broken', 'JSON is not valid')
    const cache = new Map<string, ParsedTheme>()
    cache.set('broken', valid)
    const lightPick = pickSlotTheme('broken', 'light', () => broken, cache)
    expect(lightPick.theme).toBe(valid)
    expect(lightPick.status).toBe('ok')
    const darkPick = pickSlotTheme('broken', 'dark', () => broken, cache)
    expect(darkPick.theme).toBe(SYSTEM_THEME)
    expect(darkPick.status).toBe('unsupported')
  })

  it('falls back to system for an error theme without cache', () => {
    const broken = createErrorTheme('broken', 'broken', 'JSON is not valid')
    const pick = pickSlotTheme('broken', 'dark', () => broken, new Map())
    expect(pick.theme).toBe(SYSTEM_THEME)
    expect(pick.status).toBe('ok')
  })
})

describe('currentThemeId', () => {
  it('maps retired ids to the remaining built-ins in one pass', () => {
    expect(currentThemeId('slack')).toBe('haze')
    expect(currentThemeId('snapshot')).toBe('system')
    expect(currentThemeId('nier-automata')).toBe('terminal-paper')
    expect(currentThemeId('classic-blue')).toBe('haze')
    expect(currentThemeId('system')).toBe('system')
    expect(currentThemeId('haze')).toBe('haze')
    expect(currentThemeId('unknown-theme')).toBe('unknown-theme')
    expect(currentThemeId('constructor')).toBe('constructor')
  })

  it('maps former built-in ids unless a user theme uses that id', () => {
    expect(currentThemeId('dossier')).toBe('terminal-paper')
    expect(currentThemeId('risograph')).toBe('terminal-paper')
    expect(currentThemeId('paper')).toBe('terminal-paper')
    expect(currentThemeId('fjord')).toBe('haze')
    expect(currentThemeId('plum')).toBe('haze')
    expect(currentThemeId('blueprint')).toBe('haze')
    expect(currentThemeId('graphite')).toBe('system')
    expect(currentThemeId('gallery')).toBe('system')
    expect(currentThemeId('terminal-paper')).toBe('terminal-paper')
    expect(currentThemeId('dusk')).toBe('dusk')
    expect(currentThemeId('dusk', new Set(['dusk']))).toBe('dusk')
    expect(currentThemeId('paper', new Set(['paper']))).toBe('paper')
    expect(currentThemeId('plum', new Set(['plum']))).toBe('plum')
    expect(currentThemeId('graphite', new Set(['graphite']))).toBe('graphite')
  })
})

describe('default selection', () => {
  it('uses system for both slots on new installations', () => {
    expect(DEFAULT_THEMES_SLICE).toEqual({ mode: 'system', lightId: 'system', darkId: 'system' })
  })
})

describe('legacySelection', () => {
  it('maps the previous single selection to slots and mode', () => {
    expect(legacySelection('system', null)).toEqual({ mode: 'system', lightId: 'system', darkId: 'system' })
    expect(legacySelection('terminal-paper', findBuiltin('terminal-paper'))).toEqual({
      mode: 'system',
      lightId: 'terminal-paper',
      darkId: 'terminal-paper'
    })
    const lightOnly = parseThemeObject('light-only', { version: 1, appearance: 'light', base: { accent: '#112233' } }, 'user')
    expect(legacySelection('light-only', lightOnly)).toEqual({
      mode: 'light',
      lightId: 'light-only',
      darkId: 'system'
    })
    const darkOnly = parseThemeObject('dark-only', { version: 1, appearance: 'dark', base: { accent: '#112233' } }, 'user')
    expect(legacySelection('dark-only', darkOnly)).toEqual({
      mode: 'dark',
      lightId: 'system',
      darkId: 'dark-only'
    })
  })

  it('keeps ids in both slots for missing or broken themes', () => {
    expect(legacySelection('ghost', null)).toEqual({ mode: 'system', lightId: 'ghost', darkId: 'ghost' })
    const broken = createErrorTheme('broken', 'broken', 'JSON is not valid')
    expect(legacySelection('broken', broken)).toEqual({ mode: 'system', lightId: 'broken', darkId: 'broken' })
  })
})

describe('migrateThemesSlice', () => {
  it('turns the v1 activeId into a legacy selection', () => {
    expect(migrateThemesSlice(1, { activeId: 'paper' })).toEqual({
      mode: 'system',
      lightId: 'system',
      darkId: 'system',
      legacyId: 'paper'
    })
    expect(migrateThemesSlice(1, {})).toEqual({
      mode: 'system',
      lightId: 'system',
      darkId: 'system',
      legacyId: 'system'
    })
  })

  it('leaves newer data untouched', () => {
    const data = { mode: 'dark', lightId: 'paper', darkId: 'dusk' }
    expect(migrateThemesSlice(2, data)).toBe(data)
  })
})

describe('modeAfterSelection', () => {
  it('forces the mode of a single-mode theme chosen in the other mode', () => {
    expect(modeAfterSelection({ mode: 'light' }, 'light', ['dark'])).toEqual({ mode: 'dark', restoreMode: 'light' })
    expect(modeAfterSelection({ mode: 'system' }, 'light', ['dark'])).toEqual({ mode: 'dark', restoreMode: 'system' })
  })

  it('keeps the mode when the theme supports the shown slot', () => {
    const current = { mode: 'dark' as const }
    expect(modeAfterSelection(current, 'dark', ['dark'])).toBe(current)
    expect(modeAfterSelection({ mode: 'system' }, 'light', ['light', 'dark'])).toEqual({ mode: 'system' })
  })

  it('does not overwrite the remembered mode when a second single-mode theme is chosen', () => {
    const forced = { mode: 'dark' as const, restoreMode: 'light' as const }
    expect(modeAfterSelection(forced, 'light', ['dark'])).toEqual({ mode: 'dark', restoreMode: 'light' })
  })

  it('restores the remembered mode when a theme with both modes is chosen', () => {
    const forced = { mode: 'dark' as const, restoreMode: 'light' as const }
    expect(modeAfterSelection(forced, 'dark', ['light', 'dark'])).toEqual({ mode: 'light' })
  })

  it('leaves the mode alone when the theme supports no mode', () => {
    const current = { mode: 'light' as const }
    expect(modeAfterSelection(current, 'light', [])).toBe(current)
  })
})

describe('selectionAfterRemoval', () => {
  it('moves every slot that used the removed theme to System', () => {
    expect(selectionAfterRemoval({ mode: 'system', lightId: 'mine', darkId: 'mine' }, 'mine')).toEqual({ mode: 'system', lightId: 'system', darkId: 'system' })
    expect(selectionAfterRemoval({ mode: 'light', lightId: 'haze', darkId: 'mine' }, 'mine')).toEqual({ mode: 'light', lightId: 'haze', darkId: 'system' })
    expect(selectionAfterRemoval({ mode: 'system', lightId: 'haze', darkId: 'dune' }, 'mine')).toEqual({ mode: 'system', lightId: 'haze', darkId: 'dune' })
  })

  it('restores the mode the removed theme had forced', () => {
    const forced = { mode: 'dark' as const, restoreMode: 'light' as const, lightId: 'haze', darkId: 'mine' }
    expect(selectionAfterRemoval(forced, 'mine')).toEqual({ mode: 'light', lightId: 'haze', darkId: 'system' })
  })

  it('keeps a mode forced by another theme', () => {
    const forced = { mode: 'dark' as const, restoreMode: 'light' as const, lightId: 'mine', darkId: 'night' }
    expect(selectionAfterRemoval(forced, 'mine')).toEqual({ mode: 'dark', restoreMode: 'light', lightId: 'system', darkId: 'night' })
  })
})
