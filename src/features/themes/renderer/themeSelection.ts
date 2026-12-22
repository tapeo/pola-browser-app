import type { ThemeSlot, ThemeSource, ThemesViewState, ThemeSummary } from '@/shared/common/types'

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

export function shownTheme(themes: ThemeSummary[], selection: ThemeSelection, slot: ThemeSlot): ThemeSummary | undefined {
  const selectedId = selectedThemeId(selection, slot)
  return themes.find((theme) => theme.id === selectedId) ?? themes[0]
}

export function supportedSlot(theme: ThemeSummary, wanted: ThemeSlot): ThemeSlot {
  if (theme.supports.includes(wanted)) {
    return wanted
  }
  return theme.supports[0] ?? wanted
}

export function usedSlots(theme: ThemeSummary, selection: ThemeSelection): ThemeSlot[] {
  return theme.supports.filter((slot) => selectedThemeId(selection, slot) === theme.id)
}

export function neighborTheme(themes: ThemeSummary[], id: string, offset: number): ThemeSummary | undefined {
  const start = themes.findIndex((theme) => theme.id === id)
  if (start === -1) {
    return undefined
  }
  for (let index = start + offset; index >= 0 && index < themes.length; index += offset) {
    const theme = themes[index]
    if (theme.status !== 'error') {
      return theme
    }
  }
  return undefined
}
