import { useMemo, useState } from 'react'
import type { ChangeEvent, KeyboardEvent, ReactNode } from 'react'
import type { ThemeImportConflictMode, ThemeImportResult } from '@/shared/common/types'

import { invokeOrThrow } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { Button, TextArea } from '@/shared/renderer/ui/components'
import { pastedThemeHasCss } from './importCss'

interface ThemeImportPanelProps {
  customCss: boolean
  onClose: () => void
  onAdded: (message: string) => void
}

function warningsText(count: number): string {
  if (count === 1) {
    return t('1 warning, see the list above.')
  }
  return t('{count} warnings, see the list above.', { count })
}

function addedMessage(name: string, warnings: string[], hasCss: boolean, customCss: boolean): string {
  let message = t('Added "{name}" and selected it.', { name })
  if (hasCss) {
    if (customCss) {
      message += t(' It uses custom CSS.')
    } else {
      message += t(' Its CSS is not applied while Custom theme CSS is off.')
    }
  }
  if (warnings.length > 0) {
    message += ` ${warningsText(warnings.length)}`
  }
  return message
}

export function ThemeImportPanel({ customCss, onClose, onAdded }: ThemeImportPanelProps): ReactNode {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [issues, setIssues] = useState<string[]>([])
  const [conflict, setConflict] = useState<{ fileName: string; name: string } | null>(null)
  const [error, setError] = useState('')

  const hasText = text.trim().length > 0
  const hasCssInText = useMemo(() => pastedThemeHasCss(text), [text])

  const submit = async (mode: ThemeImportConflictMode): Promise<void> => {
    setBusy(true)
    setError('')
    try {
      const result = (await invokeOrThrow('themes.import', { text, onConflict: mode })) as ThemeImportResult
      if (result.status === 'invalid') {
        setIssues(result.issues)
        setConflict(null)
        return
      }
      if (result.status === 'conflict') {
        setConflict({ fileName: result.fileName, name: result.name })
        setIssues([])
        return
      }
      setIssues([])
      setConflict(null)
      onAdded(addedMessage(result.name, result.warnings, result.hasCss, customCss))
    } catch (caught) {
      let message = String(caught)
      if (caught instanceof Error) {
        message = caught.message
      }
      setError(message)
    } finally {
      setBusy(false)
    }
  }

  const handleChange = (event: ChangeEvent<HTMLTextAreaElement>): void => {
    setText(event.target.value)
    if (conflict) {
      setConflict(null)
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    const withModifier = event.metaKey || event.ctrlKey
    if (event.key === 'Enter' && withModifier) {
      event.preventDefault()
      if (!busy && hasText) {
        void submit('ask')
      }
    }
  }

  let errorRow: ReactNode = null
  if (error) {
    errorRow = <div className="settings-error">{error}</div>
  }

  let issueRows: ReactNode = null
  if (issues.length > 0) {
    issueRows = (
      <div className="settings-errors">
        <div className="settings-error">{t('Theme not added.')}</div>
        {issues.map((issue, index) => (
          <div key={index} className="settings-error">
            {issue}
          </div>
        ))}
      </div>
    )
  }

  let cssNote: ReactNode = null
  if (hasCssInText) {
    cssNote = (
      <p className="settings-hint" role="note">
        {t('This theme includes custom CSS. CSS can restyle or hide parts of Pola, so add it only if you trust its source. If something breaks, turn off Custom theme CSS below or choose View › Toggle custom theme CSS.')}
      </p>
    )
  }

  let actions: ReactNode
  if (conflict) {
    actions = (
      <div className="theme-import-conflict">
        <div className="theme-import-conflict-row">
          {t('A theme file named {file} already exists ("{name}").', { file: conflict.fileName, name: conflict.name })}
        </div>
        <div className="theme-import-actions">
          <Button variant="primary" disabled={busy} onClick={() => void submit('replace')}>
            {t('Replace')}
          </Button>
          <Button disabled={busy} onClick={() => void submit('keepBoth')}>
            {t('Keep both')}
          </Button>
          <Button disabled={busy} onClick={onClose}>
            {t('Cancel')}
          </Button>
        </div>
      </div>
    )
  } else {
    actions = (
      <div className="theme-import-actions">
        <Button variant="primary" disabled={!hasText || busy} onClick={() => void submit('ask')}>
          {t('Add theme')}
        </Button>
        <Button disabled={busy} onClick={onClose}>
          Cancel
        </Button>
      </div>
    )
  }

  return (
    <div className="theme-import">
      <p className="settings-hint">{t('Paste the contents of a theme file. It is saved to the themes folder and applied right away.')}</p>
      <TextArea
        className="theme-import-text"
        rows={12}
        autoFocus
        spellCheck={false}
        aria-label={t('Theme JSON')}
        placeholder={`{ "version": 1, "name": "${t('My theme')}", "base": { ... } }`}
        value={text}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
      />
      {errorRow}
      {issueRows}
      {cssNote}
      {actions}
    </div>
  )
}
