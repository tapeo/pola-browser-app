import type { ReactNode } from 'react'
import { isFeaturedBuiltin } from '@/shared/common/themeCatalog'
import type { ThemeMode, ThemeSlot, ThemeSummary, ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { currentPlatformCopy } from '@/shared/renderer/platform'
import { Button, FormGroup, FormRow } from '@/shared/renderer/ui/components'

function sourceLabel(theme: ThemeSummary): string {
  if (theme.source === 'system') {
    return t('System')
  }
  if (theme.source === 'builtin') {
    return t('Built-in')
  }
  if (theme.fileName) {
    return theme.fileName
  }
  return t('User theme')
}

function themeDetails(theme: ThemeSummary): string {
  const parts: string[] = [sourceLabel(theme)]
  if (theme.status === 'error') {
    parts.push(t('Error'))
    return parts.join(' · ')
  }
  if (theme.issues.length === 1) {
    parts.push(t('1 warning, see the list above.'))
  } else if (theme.issues.length > 1) {
    parts.push(t('{count} warnings, see the list above.', { count: theme.issues.length }))
  }
  return parts.join(' · ')
}

function Swatches({ colors }: { colors: string[] }): ReactNode {
  if (colors.length === 0) {
    return null
  }
  return (
    <span className="theme-swatches" aria-hidden="true">
      {colors.map((color, index) => (
        <span key={`${color}-${index}`} className="theme-swatch" style={{ background: color }} />
      ))}
    </span>
  )
}

function ThemeRow({
  theme,
  slot,
  selectedId,
  customCss
}: {
  theme: ThemeSummary
  slot: ThemeSlot
  selectedId: string
  customCss: boolean
}): ReactNode {
  const active = theme.id === selectedId
  const disabled = theme.status === 'error'
  const showEdit = theme.source === 'user' && Boolean(theme.fileName)
  const showDuplicate = theme.source !== 'system' && theme.status !== 'error'
  let badgeClassName = 'theme-badge'
  let badgeTitle = t('This theme uses custom CSS')
  if (!customCss) {
    badgeClassName += ' off'
    badgeTitle = t('This theme uses custom CSS, which is turned off')
  }
  return (
    <FormRow
      label={
        <span className="theme-row-label">
          <input
            type="radio"
            name={`theme-${slot}`}
            checked={active}
            disabled={disabled}
            aria-label={t('Use {name} for {slot} mode', { name: theme.name, slot: t(slot) })}
            onChange={() => void invoke('themes.select', { id: theme.id, slot })}
          />
          <Swatches colors={theme.swatches[slot]} />
          <span className="theme-name">{theme.name}</span>
          {theme.hasCss ? (
            <span className={badgeClassName} title={badgeTitle}>
              CSS
            </span>
          ) : null}
        </span>
      }
      sub={themeDetails(theme)}
    >
      {showEdit ? (
        <Button small onClick={() => void invoke('themes.openFile', { id: theme.id })}>
          {t('Edit')}
        </Button>
      ) : null}
      {showDuplicate ? (
        <Button small onClick={() => void invoke('themes.duplicate', { id: theme.id })}>
          {t('Duplicate')}
        </Button>
      ) : null}
    </FormRow>
  )
}

function slotHint(slot: ThemeSlot, mode: ThemeMode, osName: string): string {
  if (slot === 'light') {
    if (mode === 'system') {
      return t('Used when {os} is in light mode.', { os: osName })
    }
    if (mode === 'light') {
      return t('Used all the time.')
    }
    return t('Not used while appearance is Always dark.')
  }
  if (mode === 'system') {
    return t('Used when {os} is in dark mode.', { os: osName })
  }
  if (mode === 'dark') {
    return t('Used all the time.')
  }
  return t('Not used while appearance is Always light.')
}

function slotTitle(slot: ThemeSlot): string {
  if (slot === 'light') {
    return t('Light theme')
  }
  return t('Dark theme')
}

export function ThemeSlotList({ view, slot }: { view: ViewState; slot: ThemeSlot }): ReactNode {
  const themesView = view.themes
  if (!themesView) {
    return null
  }
  const title = slotTitle(slot)
  const hint = slotHint(slot, themesView.mode, currentPlatformCopy().osName)
  let selectedId = themesView.lightId
  let status = themesView.lightStatus
  if (slot === 'dark') {
    selectedId = themesView.darkId
    status = themesView.darkStatus
  }
  let listClass = 'theme-slot-list'
  if (themesView.mode !== 'system' && themesView.mode !== slot) {
    listClass += ' dimmed'
  }
  const eligible = themesView.themes.filter((theme) => theme.supports.includes(slot))
  const system = eligible.filter((theme) => theme.source === 'system')
  const featured = eligible.filter((theme) => theme.source === 'builtin' && isFeaturedBuiltin(theme.id))
  const user = eligible.filter((theme) => theme.source === 'user')
  const more = eligible.filter((theme) => theme.source === 'builtin' && !isFeaturedBuiltin(theme.id))
  const moreSelected = more.some((theme) => theme.id === selectedId)
  const rows = (themes: ThemeSummary[]): ReactNode =>
    themes.map((theme) => (
      <ThemeRow
        key={`${theme.source}:${theme.id}`}
        theme={theme}
        slot={slot}
        selectedId={selectedId}
        customCss={themesView.customCss}
      />
    ))
  return (
    <div className="theme-slot">
      <h3 className="theme-slot-title">{title}</h3>
      <p className="settings-hint">{hint}</p>
      {status === 'missing' ? (
        <div className="settings-error">{t('The {slot} theme "{id}" is missing. Using System.', { slot, id: selectedId })}</div>
      ) : null}
      {status === 'unsupported' ? (
        <div className="settings-error">
          {t('The {slot} theme "{id}" does not support {slot} mode. Using System.', { slot, id: selectedId })}
        </div>
      ) : null}
      <div className={listClass}>
        <FormGroup>{rows([...system, ...featured])}</FormGroup>
        {user.length > 0 ? (
          <>
            <h4 className="theme-group-title">{t('Your themes')}</h4>
            <FormGroup>{rows(user)}</FormGroup>
          </>
        ) : null}
        {more.length > 0 ? (
          <details className="theme-more" open={moreSelected || undefined}>
            <summary>
              {t('More themes')} <span className="theme-more-count">{more.length}</span>
            </summary>
            <FormGroup>{rows(more)}</FormGroup>
          </details>
        ) : null}
      </div>
    </div>
  )
}
