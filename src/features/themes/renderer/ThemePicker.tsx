import { useRef } from 'react'
import type { ReactNode } from 'react'
import type { ThemeSlot, ThemesViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { Button } from '@/shared/renderer/ui/components'

import { ThemeDetails } from './ThemeDetails'
import { ThemeSlider } from './ThemeSlider'
import { orderThemes, shownTheme, selectedThemeId } from './themeSelection'

function themeName(themesView: ThemesViewState, slot: ThemeSlot): string {
  const id = selectedThemeId(themesView, slot)
  return themesView.themes.find((theme) => theme.id === id)?.name ?? id
}

function SlotProblem({ themesView, slot }: { themesView: ThemesViewState; slot: ThemeSlot }): ReactNode {
  let status = themesView.lightStatus
  if (slot === 'dark') {
    status = themesView.darkStatus
  }
  if (status === 'ok') {
    return null
  }
  const params = { slot: t(slot), id: selectedThemeId(themesView, slot) }
  let message = t('The {slot} theme "{id}" is missing. Using System.', params)
  if (status === 'unsupported') {
    message = t('The {slot} theme "{id}" does not support {slot} mode. Using System.', params)
  }
  return <div className="settings-error">{message}</div>
}

function forcedModeNotice(themesView: ThemesViewState): string | null {
  if (!themesView.modeForced) {
    return null
  }
  const applied = themesView.themes.find((theme) => theme.id === themesView.resolvedId)
  if (!applied) {
    return null
  }
  if (themesView.mode === 'dark') {
    return t('"{name}" is dark only. Appearance is set to Always dark until you choose a theme with both modes.', { name: applied.name })
  }
  return t('"{name}" is light only. Appearance is set to Always light until you choose a theme with both modes.', { name: applied.name })
}

export function ThemePicker({ themesView }: { themesView: ThemesViewState }): ReactNode {
  const pickerRef = useRef<HTMLDivElement>(null)
  const themes = orderThemes(themesView.themes)
  const theme = shownTheme(themes, themesView, themesView.slot) ?? themes[0]
  if (!theme) {
    return null
  }
  const apply = (id: string): void => {
    void invoke('themes.select', { id })
  }
  const notice = forcedModeNotice(themesView)
  const broken = themes.filter((item) => item.source === 'user' && item.status === 'error' && item.id !== theme.id)
  const focusPicker = (): void => pickerRef.current?.focus()
  return (
    <div className="theme-picker" ref={pickerRef} tabIndex={-1}>
      {notice ? (
        <p className="settings-hint" role="status">
          {notice}
        </p>
      ) : (
        <p className="settings-hint">
          {t('In light mode: {light}. In dark mode: {dark}.', {
            light: themeName(themesView, 'light'),
            dark: themeName(themesView, 'dark')
          })}
        </p>
      )}
      <SlotProblem themesView={themesView} slot="light" />
      <SlotProblem themesView={themesView} slot="dark" />
      <ThemeSlider themes={themes} themesView={themesView} selectedId={theme.id} onSelect={apply} />
      <ThemeDetails theme={theme} themesView={themesView} onRemoved={focusPicker} />
      {broken.map((item) => (
        <ThemeDetails key={item.id} theme={item} themesView={themesView} onRemoved={focusPicker} />
      ))}
      <div className="theme-gallery-row">
        <Button variant="plain" onClick={() => void invoke('themes.openGallery')}>
          {t('More themes')}
        </Button>
      </div>
    </div>
  )
}
