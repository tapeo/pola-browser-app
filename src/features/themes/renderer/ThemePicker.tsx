import { useState } from 'react'
import type { ReactNode } from 'react'
import type { ThemeSummary, ThemeSlot, ThemesViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { IconButton } from '@/shared/renderer/ui/components'

import { ThemeCard } from './ThemeCard'
import { orderThemes, selectedThemeId } from './themeSelection'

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

function BrokenTheme({ theme }: { theme: ThemeSummary }): ReactNode {
  const canEdit = Boolean(theme.fileName)
  return (
    <div className="theme-broken" role="group" aria-label={theme.name}>
      <div className="theme-broken-header">
        <span className="theme-broken-name">{theme.name}</span>
        {canEdit && (
          <div className="theme-card-actions">
            <IconButton small icon="edit" label={t('Edit')} onClick={() => void invoke('themes.openFile', { id: theme.id })} />
            <IconButton small icon="trash" label={t('Remove')} onClick={() => void invoke('themes.remove', { id: theme.id })} />
          </div>
        )}
      </div>
      {theme.issues.map((issue, index) => (
        <div key={index} className="settings-error">
          {issue}
        </div>
      ))}
    </div>
  )
}

function SelectedWarnings({ themes }: { themes: ThemeSummary[] }): ReactNode {
  if (themes.length === 0) {
    return null
  }
  return (
    <div className="theme-warnings">
      {themes.map((theme) => (
        <div key={`${theme.source}:${theme.id}`} className="settings-warning">
          <div className="theme-warning-name">{theme.name}</div>
          {theme.issues.map((issue, index) => (
            <div key={index}>{issue}</div>
          ))}
        </div>
      ))}
    </div>
  )
}

export function ThemePicker({ themesView }: { themesView: ThemesViewState }): ReactNode {
  const [notice, setNotice] = useState('')
  const ordered = orderThemes(themesView.themes)
  const themes = ordered.filter((theme) => theme.status !== 'error')
  const broken = ordered.filter((theme) => theme.source === 'user' && theme.status === 'error')
  const warnings = themes.filter((theme) => {
    if (theme.status !== 'warning' || theme.issues.length === 0) {
      return false
    }
    return theme.id === themesView.lightId || theme.id === themesView.darkId
  })
  const selectSlot = (id: string, slot: ThemeSlot): void => {
    void invoke('themes.select', { id, slot })
    if (slot === themesView.slot) {
      setNotice('')
      return
    }
    const theme = themesView.themes.find((item) => item.id === id)
    if (!theme) {
      return
    }
    setNotice(t('The {slot} theme is now {name}. It applies when {slot} mode is active.', { slot: t(slot), name: theme.name }))
  }
  const selectAll = (id: string): void => {
    setNotice('')
    void invoke('themes.select', { id })
  }
  return (
    <div className="theme-picker">
      <SlotProblem themesView={themesView} slot="light" />
      <SlotProblem themesView={themesView} slot="dark" />
      <div className="theme-grid">
        {themes.map((theme) => (
          <ThemeCard
            key={`${theme.source}:${theme.id}`}
            theme={theme}
            themesView={themesView}
            onSelectSlot={selectSlot}
            onSelectAll={selectAll}
          />
        ))}
      </div>
      {Boolean(notice) && (
        <p className="settings-hint theme-notice" role="status">
          {notice}
        </p>
      )}
      <SelectedWarnings themes={warnings} />
      {broken.length > 0 && (
        <div className="theme-broken-list">
          {broken.map((theme) => (
            <BrokenTheme key={`${theme.source}:${theme.id}`} theme={theme} />
          ))}
        </div>
      )}
    </div>
  )
}
