import type { ThemeSlot, ThemeSource, ThemesViewState, ThemeSummary } from '@/shared/common/types'
import { t } from '@/shared/renderer/i18n'

const SOURCE_ORDER: ThemeSource[] = ['system', 'user', 'builtin']

type ThemeSelection = Pick<ThemesViewState, 'lightId' | 'darkId'>

export function orderThemes(themes: ThemeSummary[]): ThemeSummary[] {
  return SOURCE_ORDER.flatMap((source) => themes.filter((theme) => theme.source === source))
}

export function selectedThemeId(selection: ThemeSelection, slot: ThemeSlot): string {
  if (slot === 'dark') {
    return selection.darkId
  }
  return selection.lightId
}

export function otherSlot(slot: ThemeSlot): ThemeSlot {
  if (slot === 'light') {
    return 'dark'
  }
  return 'light'
}

export function supportLabel(theme: ThemeSummary): string {
  if (theme.supports.length > 1) {
    return t('Light and dark')
  }
  if (theme.supports.includes('light')) {
    return t('Light only')
  }
  return t('Dark only')
}
