import { describe, expect, it } from 'vitest'
import type { ThemeSlot, ThemeSource, ThemeSummary } from '@/shared/common/types'

import { neighborTheme, orderThemes, shownTheme, supportedSlot, usedSlots } from './themeSelection'

function makeTheme(
  id: string,
  source: ThemeSource,
  supports: ThemeSlot[] = ['light', 'dark'],
  status: ThemeSummary['status'] = 'ok'
): ThemeSummary {
  return {
    id,
    name: id,
    source,
    appearance: 'system',
    supports,
    status,
    issues: [],
    swatches: { light: [], dark: [] },
    preview: {},
    hasCss: false
  }
}

const SYSTEM = makeTheme('system', 'system')
const HAZE = makeTheme('haze', 'builtin')
const PAPER = makeTheme('paper', 'builtin', ['light'])
const MINE = makeTheme('mine', 'user')
const THEMES = [SYSTEM, HAZE, PAPER, MINE]
const SELECTION = { lightId: 'paper', darkId: 'haze' }

describe('theme selection', () => {
  it('lists System, then user themes, then built-in themes', () => {
    expect(orderThemes(THEMES).map((theme) => theme.id)).toEqual(['system', 'mine', 'haze', 'paper'])
  })

  it('shows the selected theme of the slot', () => {
    expect(shownTheme(THEMES, SELECTION, 'light')).toBe(PAPER)
    expect(shownTheme(THEMES, SELECTION, 'dark')).toBe(HAZE)
  })

  it('falls back to the first theme when the selected one is gone', () => {
    expect(shownTheme(THEMES, { lightId: 'gone', darkId: 'gone' }, 'dark')).toBe(SYSTEM)
  })

  it('shows a single-mode theme in the mode it supports', () => {
    expect(supportedSlot(PAPER, 'dark')).toBe('light')
    expect(supportedSlot(HAZE, 'dark')).toBe('dark')
  })

  it('reports the slots that use a theme', () => {
    expect(usedSlots(PAPER, SELECTION)).toEqual(['light'])
    expect(usedSlots(HAZE, SELECTION)).toEqual(['dark'])
    expect(usedSlots(MINE, SELECTION)).toEqual([])
  })

  it('steps through the slider and stops at the ends', () => {
    expect(neighborTheme(THEMES, 'system', 1)).toBe(HAZE)
    expect(neighborTheme(THEMES, 'system', -1)).toBeUndefined()
    expect(neighborTheme(THEMES, 'mine', 1)).toBeUndefined()
  })

  it('skips themes with errors while stepping through the slider', () => {
    const BROKEN = makeTheme('broken', 'user', ['light', 'dark'], 'error')
    const themes = [SYSTEM, BROKEN, HAZE]
    expect(neighborTheme(themes, 'system', 1)).toBe(HAZE)
    expect(neighborTheme(themes, 'broken', 1)).toBe(HAZE)
    expect(neighborTheme(themes, 'haze', -1)).toBe(SYSTEM)
  })
})
