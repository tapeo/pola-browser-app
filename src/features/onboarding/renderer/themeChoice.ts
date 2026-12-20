import { platformCopy, type PolaPlatform } from '@/shared/common/platform'
import { isFeaturedBuiltin } from '@/shared/common/themeCatalog'
import type { ThemeMode, ThemeSlot, ThemeSummary } from '@/shared/common/types'

export function isPickable(theme: ThemeSummary): boolean {
  return theme.status !== 'error'
}

export function isOnboardingChoice(theme: ThemeSummary, resolvedId: string): boolean {
  if (!isPickable(theme)) {
    return false
  }
  if (theme.source === 'builtin' && !isFeaturedBuiltin(theme.id) && theme.id !== resolvedId) {
    return false
  }
  return true
}

export function themeCaption(theme: ThemeSummary, platform: PolaPlatform = 'darwin'): string {
  if (theme.source === 'system') {
    return `Matches ${platformCopy(platform).osName}`
  }
  const light = theme.supports.includes('light')
  const dark = theme.supports.includes('dark')
  if (light && dark) {
    return 'Light and dark'
  }
  if (light) {
    return 'Light only'
  }
  return 'Dark only'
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

export function previewSwatches(theme: ThemeSummary, slot: ThemeSlot): string[] {
  const current = theme.swatches[slot]
  if (current.length > 0) {
    return current
  }
  let other: ThemeSlot = 'light'
  if (slot === 'light') {
    other = 'dark'
  }
  return theme.swatches[other]
}
