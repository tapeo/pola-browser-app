import type { ReactNode } from 'react'
import type { ThemeMode, ThemeSummary, ThemesViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { ThemePreview } from '@/shared/renderer/ui/ThemePreview'

const MODES: ThemeMode[] = ['system', 'light', 'dark']

function modeLabel(mode: ThemeMode): string {
  if (mode === 'system') {
    return t('System')
  }
  if (mode === 'light') {
    return t('Light')
  }
  return t('Dark')
}

function themeFor(themesView: ThemesViewState, id: string): ThemeSummary | undefined {
  const found = themesView.themes.find((theme) => theme.id === id)
  if (found) {
    return found
  }
  return themesView.themes[0]
}

function ThemePreviewForSlot({ themesView, slot }: { themesView: ThemesViewState; slot: 'light' | 'dark' }): ReactNode {
  let id = themesView.lightId
  if (slot === 'dark') {
    id = themesView.darkId
  }
  const theme = themeFor(themesView, id)
  if (!theme) {
    return null
  }
  return <ThemePreview theme={theme} slot={slot} />
}

function ModePreview({ mode, themesView }: { mode: ThemeMode; themesView: ThemesViewState }): ReactNode {
  if (mode === 'light') {
    return <ThemePreviewForSlot themesView={themesView} slot="light" />
  }
  if (mode === 'dark') {
    return <ThemePreviewForSlot themesView={themesView} slot="dark" />
  }
  return (
    <span className="appearance-preview-split">
      <span className="appearance-preview-layer">
        <ThemePreviewForSlot themesView={themesView} slot="light" />
      </span>
      <span className="appearance-preview-layer clipped">
        <ThemePreviewForSlot themesView={themesView} slot="dark" />
      </span>
    </span>
  )
}

interface AppearanceCardsProps {
  themesView: ThemesViewState
}

export function AppearanceCards({ themesView }: AppearanceCardsProps): ReactNode {
  const change = (mode: ThemeMode): void => {
    void invoke('themes.setMode', { mode })
  }
  const current = themesView.mode
  return (
    <div className="appearance-cards" role="radiogroup" aria-label={t('Appearance')}>
      {MODES.map((mode) => {
        const selected = mode === current
        return (
          <label key={mode} className="appearance-card" data-selected={String(selected)}>
            <input
              type="radio"
              className="appearance-card-radio"
              name="appearance-mode"
              value={mode}
              checked={selected}
              aria-label={modeLabel(mode)}
              onChange={() => change(mode)}
            />
            <span className="appearance-card-preview">
              <ModePreview mode={mode} themesView={themesView} />
            </span>
            <span className="appearance-card-label">{modeLabel(mode)}</span>
          </label>
        )
      })}
    </div>
  )
}
