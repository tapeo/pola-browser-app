import type { ReactNode } from 'react'
import { isFeaturedBuiltin } from '@/shared/common/themeCatalog'
import type { ThemeMode, ThemeSlot, ThemeSummary, ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { currentPlatformCopy } from '@/shared/renderer/platform'
import { Button, FormGroup, FormRow } from '@/shared/renderer/ui/components'

function sourceLabel(theme: ThemeSummary): string {
  if (theme.source === 'system') {
    return 'System'
  }
  if (theme.source === 'builtin') {
    return 'Built-in'
  }
  if (theme.fileName) {
    return theme.fileName
  }
  return 'User theme'
}

function themeDetails(theme: ThemeSummary): string {
  const parts: string[] = [sourceLabel(theme)]
  if (theme.status === 'error') {
    parts.push('Error')
    return parts.join(' · ')
  }
  if (theme.issues.length === 1) {
    parts.push('1 warning')
  } else if (theme.issues.length > 1) {
    parts.push(`${theme.issues.length} warnings`)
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
  let badgeTitle = 'This theme uses custom CSS'
  if (!customCss) {
    badgeClassName += ' off'
    badgeTitle = 'This theme uses custom CSS, which is turned off'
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
            aria-label={`Use ${theme.name} for ${slot} mode`}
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
          Edit
        </Button>
      ) : null}
      {showDuplicate ? (
        <Button small onClick={() => void invoke('themes.duplicate', { id: theme.id })}>
          Duplicate
        </Button>
      ) : null}
    </FormRow>
  )
}

function slotHint(slot: ThemeSlot, mode: ThemeMode, osName: string): string {
  if (slot === 'light') {
    if (mode === 'system') {
      return `Used when ${osName} is in light mode.`
    }
    if (mode === 'light') {
      return 'Used all the time.'
    }
    return 'Not used while appearance is Always dark.'
  }
  if (mode === 'system') {
    return `Used when ${osName} is in dark mode.`
  }
  if (mode === 'dark') {
    return 'Used all the time.'
  }
  return 'Not used while appearance is Always light.'
}

function slotTitle(slot: ThemeSlot): string {
  if (slot === 'light') {
    return 'Light theme'
  }
  return 'Dark theme'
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
        <div className="settings-error">The {slot} theme "{selectedId}" is missing. Using System.</div>
      ) : null}
      {status === 'unsupported' ? (
        <div className="settings-error">
          The {slot} theme "{selectedId}" does not support {slot} mode. Using System.
        </div>
      ) : null}
      <div className={listClass}>
        <FormGroup>{rows([...system, ...featured])}</FormGroup>
        {user.length > 0 ? (
          <>
            <h4 className="theme-group-title">Your themes</h4>
            <FormGroup>{rows(user)}</FormGroup>
          </>
        ) : null}
        {more.length > 0 ? (
          <details className="theme-more" open={moreSelected || undefined}>
            <summary>
              More themes <span className="theme-more-count">{more.length}</span>
            </summary>
            <FormGroup>{rows(more)}</FormGroup>
          </details>
        ) : null}
      </div>
    </div>
  )
}
