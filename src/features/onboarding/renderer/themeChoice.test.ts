import { describe, expect, it } from 'vitest'
import type { ThemeSlot, ThemeSource, ThemeStatus, ThemeSummary } from '@/shared/common/types'
import { isOnboardingChoice, isPickable, modeForTheme, themeCaption } from './themeChoice'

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
  return {
    id: options?.id ?? 'sample',
    name: 'Sample',
    source,
    appearance: 'system',
    supports,
    status,
    issues: [],
    swatches: { light: options?.lightSwatches ?? [], dark: options?.darkSwatches ?? [] },
    preview: {},
    hasCss: false
  }
}

describe('theme choice', () => {
  it('describes the built-in themes in every language', () => {
    expect(themeCaption(makeTheme({ id: 'system', source: 'system' }))).toBe('Follows your system colors and appearance.')
    expect(themeCaption(makeTheme({ id: 'system', source: 'system' }), 'it')).toBe('Segue i colori e l’aspetto del sistema.')
    expect(themeCaption(makeTheme({ id: 'haze' }))).toBe('Soft lavender-gray surfaces with grainy texture and blue accents.')
    expect(themeCaption(makeTheme({ id: 'terminal-paper' }))).toBe('Paper and ink tones, monospaced type, square corners and a green accent.')
    expect(themeCaption(makeTheme({ id: 'high-contrast' }))).toBe('Strong borders, larger text and a solid focus ring.')
    expect(themeCaption(makeTheme({ id: 'dusk' }))).toBe('Warm clay and rose surfaces with a burnt orange accent.')
    expect(themeCaption(makeTheme({ id: 'dune' }))).toBe('Clay hills on ivory, pebble-shaped Essentials and serif titles.')
    expect(themeCaption(makeTheme({ id: 'glass' }))).toBe('Neutral gray surfaces with refracting liquid glass on the address field and bottom bar.')
    expect(themeCaption(makeTheme({ id: 'custom', source: 'user' }))).toBe('Light and dark')
    expect(themeCaption(makeTheme({ id: 'custom', source: 'user', supports: ['light'] }))).toBe('Light only')
    expect(themeCaption(makeTheme({ id: 'custom', source: 'user', supports: ['dark'] }))).toBe('Dark only')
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

  it('keeps onboarding on System, built-ins and the selected user theme', () => {
    expect(isOnboardingChoice(makeTheme({ id: 'haze' }), 'haze')).toBe(true)
    expect(isOnboardingChoice(makeTheme({ id: 'terminal-paper' }), 'haze')).toBe(true)
    expect(isOnboardingChoice(makeTheme({ id: 'high-contrast' }), 'haze')).toBe(true)
    expect(isOnboardingChoice(makeTheme({ id: 'dusk' }), 'haze')).toBe(true)
    expect(isOnboardingChoice(makeTheme({ id: 'system', source: 'system' }), 'haze')).toBe(true)
    expect(isOnboardingChoice(makeTheme({ id: 'custom', source: 'user' }), 'haze')).toBe(false)
    expect(isOnboardingChoice(makeTheme({ id: 'custom', source: 'user' }), 'custom')).toBe(true)
    expect(isOnboardingChoice(makeTheme({ id: 'haze', status: 'error' }), 'haze')).toBe(false)
  })
})
