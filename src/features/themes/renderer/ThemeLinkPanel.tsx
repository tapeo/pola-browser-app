import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { ThemeImportConflictMode, ThemeImportResult, ThemeLinkErrorKind, ThemeLinkView, ThemesViewState } from '@/shared/common/types'

import { invoke, invokeOrThrow } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { ThemePreview } from '@/shared/renderer/ui/ThemePreview'
import { Button } from '@/shared/renderer/ui/components'
import { themeNotes } from './themeNotes'
import { supportLabel } from './themeSelection'

interface ThemeLinkPanelProps {
  themesView: ThemesViewState
  link: ThemeLinkView
  onApplied: (message: string) => void
}

function errorText(kind: ThemeLinkErrorKind): string {
  if (kind === 'not-found') {
    return t('This theme is not in the gallery.')
  }
  if (kind === 'unsupported') {
    return t('Update Pola to use this theme.')
  }
  return t('Could not get the theme. Check your connection.')
}

function ErrorActions({ link, onCancel }: { link: Extract<ThemeLinkView, { status: 'error' }>; onCancel: () => void }): ReactNode {
  let primary: ReactNode = null
  if (link.kind === 'offline') {
    primary = (
      <Button variant="primary" onClick={() => void invoke('themes.openLink', { id: link.id })}>
        {t('Try again')}
      </Button>
    )
  } else if (link.kind === 'unsupported') {
    primary = (
      <Button variant="primary" onClick={() => void invoke('shell.openSettings', { section: 'about' })}>
        {t('Check for updates')}
      </Button>
    )
  }
  return (
    <div className="theme-import-actions">
      {primary}
      <Button onClick={onCancel}>{t('Cancel')}</Button>
    </div>
  )
}

export function ThemeLinkPanel({ themesView, link, onApplied }: ThemeLinkPanelProps): ReactNode {
  const ref = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string[]>([])

  useEffect(() => {
    ref.current?.focus()
  }, [link.status, link.id])

  const cancel = (): void => {
    void invoke('themes.cancelLink')
  }

  const apply = async (onConflict?: ThemeImportConflictMode): Promise<void> => {
    if (link.status !== 'ready') {
      return
    }
    setBusy(true)
    setFailure([])
    try {
      const result = (await invokeOrThrow('themes.applyLink', onConflict ? { onConflict } : undefined)) as ThemeImportResult
      if (result.status === 'invalid') {
        setFailure(result.issues)
        return
      }
      if (result.status === 'added') {
        let message = t('"{name}" is now in use.', { name: link.name })
        if (result.supports.length > 0 && !result.supports.includes(themesView.slot)) {
          message = t('"{name}" is set for {slot} mode. It applies when Pola is in {slot} mode.', {
            name: link.name,
            slot: t(result.supports[0])
          })
        }
        onApplied(message + themeNotes(result.warnings, result.hasCss, themesView.customCss))
      }
    } catch (caught) {
      let message = String(caught)
      if (caught instanceof Error) {
        message = caught.message
      }
      setFailure([message])
    } finally {
      setBusy(false)
    }
  }

  let body: ReactNode
  if (link.status === 'loading') {
    body = (
      <>
        <p className="settings-hint" role="status">
          {t('Getting the theme…')}
        </p>
        <div className="theme-import-actions">
          <Button onClick={cancel}>{t('Cancel')}</Button>
        </div>
      </>
    )
  } else if (link.status === 'error') {
    body = (
      <>
        <p className="settings-hint" role="status">
          {errorText(link.kind)}
        </p>
        <ErrorActions link={link} onCancel={cancel} />
      </>
    )
  } else {
    let byline = t('Built into Pola')
    if (link.author) {
      byline = t('by {author}', { author: link.author })
    }
    let cssNote: ReactNode = null
    if (link.hasCss) {
      cssNote = (
        <p className="settings-hint" role="note">
          {t('This theme includes custom CSS. CSS can restyle or hide parts of Pola, so add it only if you trust its source. If something breaks, turn off Custom theme CSS below or choose View › Toggle custom theme CSS.')}
        </p>
      )
    }
    let warningNote: ReactNode = null
    if (link.warnings.length > 0) {
      warningNote = <p className="settings-hint">{link.warnings.join(' ')}</p>
    }
    let failureRows: ReactNode = null
    if (failure.length > 0) {
      failureRows = (
        <div className="settings-errors">
          {failure.map((issue, index) => (
            <div key={index} className="settings-error">
              {issue}
            </div>
          ))}
        </div>
      )
    }
    let actions: ReactNode
    if (link.conflictFile) {
      actions = (
        <div className="theme-import-conflict">
          <div className="theme-import-conflict-row" role="status">
            {t('A different theme is already saved as {file}.', { file: link.conflictFile })}
          </div>
          <div className="theme-import-actions">
            <Button variant="primary" disabled={busy} onClick={() => void apply('replace')}>
              {t('Replace')}
            </Button>
            <Button disabled={busy} onClick={() => void apply('keepBoth')}>
              {t('Keep both')}
            </Button>
            <Button disabled={busy} onClick={cancel}>
              {t('Cancel')}
            </Button>
          </div>
        </div>
      )
    } else {
      actions = (
        <div className="theme-import-actions">
          <Button variant="primary" disabled={busy} onClick={() => void apply()}>
            {t('Use theme')}
          </Button>
          <Button disabled={busy} onClick={cancel}>
            {t('Cancel')}
          </Button>
        </div>
      )
    }
    body = (
      <>
        <div className="theme-link-summary">
          <div className="theme-link-preview">
            <ThemePreview theme={link.summary} slot={themesView.slot} />
          </div>
          <div className="theme-link-text">
            <div className="theme-link-name">{link.name}</div>
            <div className="settings-hint">
              {byline} · {supportLabel(link.summary)}
            </div>
          </div>
        </div>
        {cssNote}
        {warningNote}
        {failureRows}
        {actions}
      </>
    )
  }

  return (
    <div className="theme-import theme-link" ref={ref} tabIndex={-1} role="region" aria-label={t('Theme from the gallery')}>
      {body}
    </div>
  )
}
