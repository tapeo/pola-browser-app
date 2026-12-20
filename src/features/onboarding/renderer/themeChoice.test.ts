import { describe, expect, it } from 'vitest'
import type { ThemeSlot, ThemeSource, ThemeStatus, ThemeSummary } from '@/shared/common/types'
import { isOnboardingChoice, isPickable, modeForTheme, previewSwatches, themeCaption } from './themeChoice'

interface ThemeOptions {
  id?: string
  source?: ThemeSource
  supports?: ThemeSlot[]
  status?: ThemeStatus
  lightSwatches?: string[]
  darkSwatches?: string[]
}

function makeTheme(options?: ThemeOptions): ThemeSummary {
  const supports = options?.supports ?? ['light', 'dark']
  const source = options?.source ?? 'builtin'
  const status = options?.status ?? 'ok'
  const lightSwatches = options?.lightSwatches ?? ['#111111', '#eeeeee', '#ff0000', '#222222']
  const darkSwatches = options?.darkSwatches ?? ['#000000', '#111111', '#00ff00', '#dddddd']
  return {
    id: options?.id ?? 'sample',
    name: 'Sample',
    source,
    appearance: 'system',
    supports,
    status,
    issues: [],
    swatches: { light: lightSwatches, dark: darkSwatches },
    hasCss: false
  }
}

describe('theme choice', () => {
  it('captions the system theme and every support combination', () => {
    expect(themeCaption(makeTheme({ source: 'system' }))).toBe('Matches macOS')
    expect(themeCaption(makeTheme({ source: 'system' }), 'win32')).toBe('Matches Windows')
    expect(themeCaption(makeTheme({ supports: ['light', 'dark'] }))).toBe('Light and dark')
    expect(themeCaption(makeTheme({ supports: ['light'] }))).toBe('Light only')
    expect(themeCaption(makeTheme({ supports: ['dark'] }))).toBe('Dark only')
  })

  it('picks the appearance mode from the supported slots', () => {
    expect(modeForTheme(makeTheme({ supports: ['light', 'dark'] }))).toBe('system')
    expect(modeForTheme(makeTheme({ supports: ['light'] }))).toBe('light')
    expect(modeForTheme(makeTheme({ supports: ['dark'] }))).toBe('dark')
  })

  it('excludes only error themes', () => {
    expect(isPickable(makeTheme({ status: 'error' }))).toBe(false)
    expect(isPickable(makeTheme({ status: 'ok' }))).toBe(true)
    expect(isPickable(makeTheme({ status: 'warning' }))).toBe(true)
  })

  it('keeps onboarding on featured built-ins plus the selected or user themes', () => {
    expect(isOnboardingChoice(makeTheme({ id: 'haze' }), 'haze')).toBe(true)
    expect(isOnboardingChoice(makeTheme({ id: 'paper' }), 'haze')).toBe(true)
    expect(isOnboardingChoice(makeTheme({ id: 'graphite' }), 'haze')).toBe(false)
    expect(isOnboardingChoice(makeTheme({ id: 'graphite' }), 'graphite')).toBe(true)
    expect(isOnboardingChoice(makeTheme({ id: 'custom', source: 'user' }), 'haze')).toBe(true)
    expect(isOnboardingChoice(makeTheme({ id: 'system', source: 'system' }), 'haze')).toBe(true)
    expect(isOnboardingChoice(makeTheme({ id: 'haze', status: 'error' }), 'haze')).toBe(false)
  })

  it('previews the current slot, falling back to the other one', () => {
    const theme = makeTheme({ lightSwatches: ['#111111'], darkSwatches: ['#000000'] })
    expect(previewSwatches(theme, 'light')).toEqual(['#111111'])
    expect(previewSwatches(theme, 'dark')).toEqual(['#000000'])
    const lightOnly = makeTheme({ lightSwatches: ['#111111'], darkSwatches: [] })
    expect(previewSwatches(lightOnly, 'dark')).toEqual(['#111111'])
    const empty = makeTheme({ lightSwatches: [], darkSwatches: [] })
    expect(previewSwatches(empty, 'light')).toEqual([])
  })
})
