import type { ReactNode } from 'react'
import type { ThemeSummary, ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { currentLocale, t } from '@/shared/renderer/i18n'
import { ThemePreview } from '@/shared/renderer/ui/ThemePreview'
import { isOnboardingChoice, modeForTheme, themeCaption } from './themeChoice'

export function ThemeStep({ view }: { view: ViewState }): ReactNode {
  const themesView = view.themes
  if (!themesView) {
    return null
  }

  const choose = async (theme: ThemeSummary): Promise<void> => {
    const result = await invoke('themes.select', { id: theme.id })
    if (result.ok) {
      await invoke('themes.setMode', { mode: modeForTheme(theme) })
    }
  }

  const pickable = themesView.themes.filter((theme) => isOnboardingChoice(theme, themesView.resolvedId))
  return (
    <div className="welcome-theme-grid" role="radiogroup" aria-label={t('Theme')}>
      {pickable.map((theme) => {
        const active = theme.id === themesView.resolvedId
        const caption = themeCaption(theme, currentLocale())
        let cardClass = 'welcome-theme-card'
        if (active) {
          cardClass += ' active'
        }
        if (theme.source === 'system') {
          cardClass += ' system'
        }
        return (
          <label key={`${theme.source}:${theme.id}`} className={cardClass}>
            <input
              type="radio"
              className="welcome-theme-radio"
              name="welcome-theme"
              value={theme.id}
              checked={active}
              aria-label={`${theme.name}, ${caption}`}
              onChange={() => void choose(theme)}
            />
            <ThemePreview theme={theme} slot={themesView.slot} />
            <span className="welcome-theme-text">
              <span className="welcome-theme-name">{theme.name}</span>
              <span className="welcome-theme-caption">{caption}</span>
            </span>
          </label>
        )
      })}
    </div>
  )
}
