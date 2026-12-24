import type { ReactNode } from 'react'
import type { ThemeSummary, ThemesViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { Button } from '@/shared/renderer/ui/components'

function sourceLabel(theme: ThemeSummary): string {
  if (theme.source === 'system') {
    return t('System')
  }
  if (theme.source === 'builtin') {
    return t('Built-in')
  }
  return theme.fileName ?? t('User theme')
}

function supportLabel(theme: ThemeSummary): string {
  if (theme.supports.length > 1) {
    return t('Light and dark')
  }
  if (theme.supports.includes('light')) {
    return t('Light only')
  }
  return t('Dark only')
}

function summaryLine(theme: ThemeSummary): string {
  if (theme.status === 'error') {
    return `${sourceLabel(theme)} · ${t('Error')}`
  }
  return `${sourceLabel(theme)} · ${supportLabel(theme)}`
}

function CssBadge({ customCss }: { customCss: boolean }): ReactNode {
  let className = 'theme-badge'
  let title = t('This theme uses custom CSS')
  if (!customCss) {
    className += ' off'
    title = t('This theme uses custom CSS, which is turned off')
  }
  return (
    <span className={className} title={title}>
      CSS
    </span>
  )
}

async function removeTheme(id: string, onRemoved: () => void): Promise<void> {
  const result = await invoke('themes.remove', { id })
  if (result.ok && result.result === true) {
    onRemoved()
  }
}

function ThemeActions({ theme, onRemoved }: { theme: ThemeSummary; onRemoved: () => void }): ReactNode {
  const canEdit = theme.source === 'user' && Boolean(theme.fileName)
  const canDuplicate = theme.source !== 'system' && theme.status !== 'error'
  if (!canEdit && !canDuplicate) {
    return null
  }
  return (
    <div className="theme-actions">
      {canEdit && <Button onClick={() => void invoke('themes.openFile', { id: theme.id })}>{t('Edit')}</Button>}
      {canDuplicate && (
        <Button onClick={() => void invoke('themes.duplicate', { id: theme.id })}>{t('Duplicate')}</Button>
      )}
      {canEdit && <Button onClick={() => void removeTheme(theme.id, onRemoved)}>{t('Remove')}</Button>}
    </div>
  )
}

interface ThemeDetailsProps {
  theme: ThemeSummary
  themesView: ThemesViewState
  onRemoved: () => void
}

export function ThemeDetails({ theme, themesView, onRemoved }: ThemeDetailsProps): ReactNode {
  return (
    <div className="theme-details">
      <div className="theme-details-header">
        <div className="theme-details-text">
          <h3 className="theme-details-name">
            {theme.name}
            {theme.hasCss && <CssBadge customCss={themesView.customCss} />}
          </h3>
          <span className="theme-details-summary">{summaryLine(theme)}</span>
        </div>
        <ThemeActions theme={theme} onRemoved={onRemoved} />
      </div>
      {theme.issues.map((issue, index) => (
        <div key={index} className="settings-error">
          {issue}
        </div>
      ))}
    </div>
  )
}
