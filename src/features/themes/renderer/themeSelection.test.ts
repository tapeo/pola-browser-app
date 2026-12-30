import { describe, expect, it } from 'vitest'
import type { ThemeSlot, ThemeSource, ThemeSummary } from '@/shared/common/types'

import { orderThemes, otherSlot, selectedThemeId, supportLabel } from './themeSelection'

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
const NIGHT = makeTheme('night', 'builtin', ['dark'])
const MINE = makeTheme('mine', 'user')
const THEMES = [SYSTEM, HAZE, PAPER, MINE]
const SELECTION = { lightId: 'paper', darkId: 'haze' }

describe('theme selection', () => {
  it('lists System, then user themes, then built-in themes', () => {
    expect(orderThemes(THEMES).map((theme) => theme.id)).toEqual(['system', 'mine', 'haze', 'paper'])
  })

  it('reports the selected theme of a slot', () => {
    expect(selectedThemeId(SELECTION, 'light')).toBe('paper')
    expect(selectedThemeId(SELECTION, 'dark')).toBe('haze')
  })

  it('names the other slot', () => {
    expect(otherSlot('light')).toBe('dark')
    expect(otherSlot('dark')).toBe('light')
  })

  it('describes the modes a theme supports', () => {
    expect(supportLabel(HAZE)).toBe('Light and dark')
    expect(supportLabel(PAPER)).toBe('Light only')
    expect(supportLabel(NIGHT)).toBe('Dark only')
  })
})
