import { translate, type Locale } from '@/shared/common/i18n'
import type { ThemeMode, ThemeSummary } from '@/shared/common/types'

export function isPickable(theme: ThemeSummary): boolean {
  return theme.status !== 'error'
}

export function isOnboardingChoice(theme: ThemeSummary, resolvedId: string): boolean {
  if (!isPickable(theme)) {
    return false
  }
  if (theme.source === 'system' || theme.source === 'builtin') {
    return true
  }
  return theme.id === resolvedId
}

const THEME_DESCRIPTIONS: Record<string, string> = {
  system: 'Follows your system colors and appearance.',
  haze: 'Soft lavender-gray surfaces with grainy texture and blue accents.',
  'terminal-paper': 'Paper and ink tones, monospaced type, square corners and a green accent.',
  'high-contrast': 'Strong borders, larger text and a solid focus ring.',
  dusk: 'Warm clay and rose surfaces with a burnt orange accent.',
  dune: 'Clay hills on ivory, pebble-shaped Essentials and serif titles.',
  glass: 'Neutral gray surfaces with refracting liquid glass on the address field and bottom bar.'
}

export function themeCaption(theme: ThemeSummary, locale: Locale = 'en'): string {
  const description = THEME_DESCRIPTIONS[theme.id]
  if (theme.source !== 'user' && description) {
    return translate(locale, description)
  }
  const light = theme.supports.includes('light')
  const dark = theme.supports.includes('dark')
  if (light && dark) {
    return translate(locale, 'Light and dark')
  }
  if (light) {
    return translate(locale, 'Light only')
  }
  return translate(locale, 'Dark only')
}

export function modeForTheme(theme: ThemeSummary): ThemeMode {
  const light = theme.supports.includes('light')
  const dark = theme.supports.includes('dark')
  if (light && dark) {
    return 'system'
  }
  if (light) {
    return 'light'
  }
  return 'dark'
}

