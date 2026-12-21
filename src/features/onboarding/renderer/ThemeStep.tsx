import type { CSSProperties, ReactNode } from 'react'
import type { ThemeSummary, ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { currentRendererPlatform } from '@/shared/renderer/platform'
import { currentLocale, t } from '@/shared/renderer/i18n'
import { isOnboardingChoice, modeForTheme, previewSwatches, themeCaption } from './themeChoice'

function Preview({ theme, swatches }: { theme: ThemeSummary; swatches: string[] }): ReactNode {
  const neutral = theme.source === 'system' || swatches.length === 0
  let boxClass = 'welcome-theme-preview'
  if (neutral) {
    boxClass += ' neutral'
  }
  let sideStyle: CSSProperties | undefined
  let mainStyle: CSSProperties | undefined
  let dotStyle: CSSProperties | undefined
  let barStyle: CSSProperties | undefined
  if (!neutral) {
    sideStyle = { background: swatches[0] }
    let mainColor = swatches[0]
    if (swatches.length > 1) {
      mainColor = swatches[1]
    }
    mainStyle = { background: mainColor }
    if (swatches.length > 2) {
      dotStyle = { background: swatches[2] }
    }
    if (swatches.length > 3) {
      barStyle = { background: swatches[3] }
    }
  }
  return (
    <span className={boxClass} aria-hidden="true">
      <span className="welcome-theme-preview-side" style={sideStyle} />
      <span className="welcome-theme-preview-main" style={mainStyle}>
        <span className="welcome-theme-preview-dot" style={dotStyle} />
        <span className="welcome-theme-preview-bar" style={barStyle} />
      </span>
    </span>
  )
}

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

  const platform = currentRendererPlatform()
  const pickable = themesView.themes.filter((theme) => isOnboardingChoice(theme, themesView.resolvedId))
  return (
    <div className="welcome-theme-grid" role="radiogroup" aria-label={t('Theme')}>
      {pickable.map((theme) => {
        const active = theme.id === themesView.resolvedId
        const caption = themeCaption(theme, platform, currentLocale())
        let cardClass = 'welcome-theme-card'
        if (active) {
          cardClass += ' active'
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
            <Preview theme={theme} swatches={previewSwatches(theme, themesView.slot)} />
            <span className="welcome-theme-name">{theme.name}</span>
            <span className="welcome-theme-caption">{caption}</span>
          </label>
        )
      })}
    </div>
  )
}
