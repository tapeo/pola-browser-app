import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { KeybindingCommandView, ViewState } from '@/shared/common/types'
import { platformCopy } from '@/shared/common/platform'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { currentRendererPlatform } from '@/shared/renderer/platform'
import { displayKey, isValidKeyString, normalizeInput } from '@/features/keybindings/shared/keys'
import { Button, FormGroup, IconButton, Keycap, SectionHeader, TextField } from '@/shared/renderer/ui/components'

const platform = currentRendererPlatform()
const copy = platformCopy(platform)

interface Props {
  view: ViewState
}

interface RowProps {
  command: KeybindingCommandView
  recording: boolean
  onRecord: () => void
  onCancel: () => void
}

function matchesFilter(command: KeybindingCommandView, filter: string): boolean {
  const needle = filter.trim().toLowerCase()
  if (!needle) {
    return true
  }
  return (
    command.title.toLowerCase().includes(needle) ||
    command.id.toLowerCase().includes(needle) ||
    command.category.toLowerCase().includes(needle)
  )
}

function groupByCategory(commands: KeybindingCommandView[]): { category: string; commands: KeybindingCommandView[] }[] {
  const groups: { category: string; commands: KeybindingCommandView[] }[] = []
  for (const command of commands) {
    const existing = groups.find((group) => group.category === command.category)
    if (existing) {
      existing.commands.push(command)
    } else {
      groups.push({ category: command.category, commands: [command] })
    }
  }
  return groups
}

function fieldContent(command: KeybindingCommandView, recording: boolean): ReactNode {
  if (recording) {
    return <span className="keybinding-field-placeholder">{t('Press keys…')}</span>
  }
  if (command.disabled) {
    return <span className="keybinding-field-note">{t('Disabled')}</span>
  }
  if (command.keys.length === 0) {
    return <span className="keybinding-field-placeholder">{t('Record shortcut')}</span>
  }
  return (
    <span className="keycap-row">
      {command.keys.map((key) => (
        <Keycap key={key}>{displayKey(key, platform)}</Keycap>
      ))}
    </span>
  )
}

function fieldLabel(command: KeybindingCommandView, recording: boolean): string {
  if (recording) {
    return t('Recording shortcut for {title}, press Escape to cancel', { title: command.title })
  }
  if (command.keys.length === 0) {
    return t('Record a shortcut for {title}', { title: command.title })
  }
  return t('Change shortcut for {title}', { title: command.title })
}

function KeybindingRow({ command, recording, onRecord, onCancel }: RowProps) {
  const hasConflict = command.conflicts.length > 0
  const canClear = command.keys.length > 0 && !recording
  const canReset = command.overridden && !recording

  let rowClass = 'keybinding-row'
  if (hasConflict) {
    rowClass += ' conflict'
  }
  let fieldClass = 'keybinding-field'
  if (recording) {
    fieldClass += ' recording'
  }
  let resetClass = 'keybinding-reset'
  if (!canReset) {
    resetClass += ' hidden'
  }
  let clearClass = 'keybinding-clear'
  if (!canClear) {
    clearClass += ' hidden'
  }

  const toggleRecording = () => {
    if (recording) {
      onCancel()
    } else {
      onRecord()
    }
  }

  let conflictNote: ReactNode = null
  if (hasConflict) {
    const keys = command.conflicts.map((key) => displayKey(key, platform)).join(', ')
    conflictNote = <span className="keybinding-conflict">{t('{keys} is used by another command', { keys })}</span>
  }

  return (
    <div className={rowClass}>
      <div className="keybinding-info" title={command.id}>
        <span className="keybinding-title">{command.title}</span>
        {conflictNote}
      </div>
      <Button
        variant="plain"
        small
        className={resetClass}
        disabled={!canReset}
        title={t('Restore the default shortcut')}
        onClick={() => void invoke('keybindings.reset', { commandId: command.id })}
      >
        {t('Reset')}
      </Button>
      <button type="button" className={fieldClass} aria-label={fieldLabel(command, recording)} onClick={toggleRecording}>
        {fieldContent(command, recording)}
      </button>
      <IconButton
        icon="remove"
        small
        label={t('Remove shortcut for {title}', { title: command.title })}
        className={clearClass}
        disabled={!canClear}
        onClick={() => void invoke('keybindings.set', { commandId: command.id, keys: null })}
      />
    </div>
  )
}

export function KeybindingsSection({ view }: Props) {
  const [filter, setFilter] = useState('')
  const [recordingId, setRecordingId] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const bindings = view.keybindings

  const stopRecording = () => {
    setRecordingId(null)
    void invoke('keybindings.setCapture', { active: false })
  }

  useEffect(() => {
    if (!recordingId) {
      return
    }
    const onKeyDown = (event: KeyboardEvent) => {
      event.preventDefault()
      event.stopPropagation()
      if (event.key === 'Escape') {
        stopRecording()
        setMessage('')
        return
      }
      const normalized = normalizeInput(
        {
          key: event.key,
          code: event.code,
          control: event.ctrlKey,
          alt: event.altKey,
          shift: event.shiftKey,
          meta: event.metaKey,
          altGraph: event.getModifierState?.('AltGraph')
        },
        platform
      )
      if (!normalized) {
        return
      }
      if (!isValidKeyString(normalized, platform)) {
        setMessage(t('{key} is not a valid key or is reserved by {os}', { key: displayKey(normalized, platform), os: copy.osName }))
        return
      }
      const conflicts = bindings.commands.filter((command) => command.id !== recordingId && command.keys.includes(normalized))
      let stealFrom: string[] = []
      if (conflicts.length > 0) {
        const names = conflicts.map((command) => `"${command.title}"`).join(', ')
        const accepted = window.confirm(t('{key} is already used by {names}. Replace it?', { key: displayKey(normalized, platform), names }))
        if (!accepted) {
          stopRecording()
          setMessage('')
          return
        }
        stealFrom = conflicts.map((command) => command.id)
      }
      const commandId = recordingId
      setRecordingId(null)
      setMessage('')
      void invoke('keybindings.setCapture', { active: false }).then(() => {
        return invoke('keybindings.set', { commandId, keys: [normalized], stealFrom })
      })
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [recordingId, bindings.commands])

  useEffect(() => {
    return () => {
      void invoke('keybindings.setCapture', { active: false })
    }
  }, [])

  const startRecording = (commandId: string) => {
    setMessage('')
    setRecordingId(commandId)
    void invoke('keybindings.setCapture', { active: true })
  }

  const cancelRecording = () => {
    stopRecording()
    setMessage('')
  }

  const resetAll = () => {
    if (window.confirm(t('Restore all default shortcuts?'))) {
      void invoke('keybindings.resetAll')
    }
  }

  const groups = groupByCategory(bindings.commands.filter((command) => matchesFilter(command, filter)))
  const hasOverrides = bindings.commands.some((command) => command.overridden)

  let errorBox: ReactNode = null
  if (bindings.errors.length > 0) {
    errorBox = (
      <div className="settings-errors">
        {bindings.errors.map((error, index) => (
          <div key={`${error.commandId ?? 'file'}-${index}`} className="settings-error">
            {error.message}
          </div>
        ))}
      </div>
    )
  }

  let messageBox: ReactNode = null
  if (message) {
    messageBox = <div className="settings-error">{message}</div>
  }

  let emptyBox: ReactNode = null
  if (groups.length === 0) {
    emptyBox = <div className="keybinding-empty">{t('No commands match "{filter}".', { filter: filter.trim() })}</div>
  }

  return (
    <div className="settings-section">
      <h2>{t('Shortcuts')}</h2>
      <p className="settings-hint">{t('Click a shortcut to record a new key combination. Changes apply right away, without a restart.')}</p>
      {errorBox}
      {messageBox}
      <div className="settings-toolbar">
        <TextField placeholder={t('Search commands')} value={filter} onChange={(event) => setFilter(event.target.value)} />
        <Button disabled={!hasOverrides} onClick={resetAll}>
          {t('Reset all')}
        </Button>
        <Button title={bindings.filePath} onClick={() => void invoke('keybindings.openFile')}>
          {t('Open keybindings.json')}
        </Button>
      </div>
      {emptyBox}
      {groups.map((group) => (
        <div key={group.category} className="keybinding-group">
          <SectionHeader>{group.category}</SectionHeader>
          <FormGroup>
            {group.commands.map((command) => (
              <KeybindingRow
                key={command.id}
                command={command}
                recording={recordingId === command.id}
                onRecord={() => startRecording(command.id)}
                onCancel={cancelRecording}
              />
            ))}
          </FormGroup>
        </div>
      ))}
    </div>
  )
}
