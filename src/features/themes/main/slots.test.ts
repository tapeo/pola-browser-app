import { describe, expect, it } from 'vitest'

import { SYSTEM_THEME, getBuiltinThemes } from './builtins'
import { createErrorTheme, parseThemeObject } from './parse'
import type { ParsedTheme } from './parse'
import { DEFAULT_THEMES_SLICE, currentThemeId, legacySelection, migrateThemesSlice, pickSlotTheme } from './slots'

function findBuiltin(id: string): ParsedTheme {
  const theme = getBuiltinThemes().find((item) => item.id === id)
  if (!theme) {
    throw new Error(`missing built-in ${id}`)
  }
  return theme
}

describe('pickSlotTheme', () => {
  it('returns the listed theme when compatible with the slot', () => {
    const paper = findBuiltin('paper')
    const pick = pickSlotTheme('paper', 'light', () => paper, new Map())
    expect(pick.theme).toBe(paper)
    expect(pick.status).toBe('ok')
    expect(pickSlotTheme('system', 'dark', () => null, new Map()).theme).toBe(SYSTEM_THEME)
  })

  it('falls back to system when the id is missing', () => {
    const pick = pickSlotTheme('ghost', 'light', () => null, new Map())
    expect(pick.theme).toBe(SYSTEM_THEME)
    expect(pick.status).toBe('missing')
  })

  it('falls back to system when the theme does not support the slot', () => {
    const dusk = findBuiltin('dusk')
    const pick = pickSlotTheme('dusk', 'light', () => dusk, new Map())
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
  it('maps retired ids to the new built-ins and leaves the rest alone', () => {
    expect(currentThemeId('slack')).toBe('plum')
    expect(currentThemeId('snapshot')).toBe('gallery')
    expect(currentThemeId('nier-automata')).toBe('dossier')
    expect(currentThemeId('classic-blue')).toBe('haze')
    expect(currentThemeId('graphite')).toBe('graphite')
    expect(currentThemeId('system')).toBe('system')
    expect(currentThemeId('unknown-theme')).toBe('unknown-theme')
    expect(currentThemeId('constructor')).toBe('constructor')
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
    expect(legacySelection('paper', findBuiltin('paper'))).toEqual({
      mode: 'light',
      lightId: 'paper',
      darkId: 'system'
    })
    expect(legacySelection('dusk', findBuiltin('dusk'))).toEqual({
      mode: 'dark',
      lightId: 'system',
      darkId: 'dusk'
    })
    expect(legacySelection('graphite', findBuiltin('graphite'))).toEqual({
      mode: 'system',
      lightId: 'graphite',
      darkId: 'graphite'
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
