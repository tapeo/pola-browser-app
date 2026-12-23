import { useState } from 'react'
import type { ReactNode } from 'react'

import { t } from '@/shared/renderer/i18n'
import { Button, FormGroup, FormRow, PopUpButton } from '@/shared/renderer/ui/components'

import { importRowState, type ImportRowState, type ImportStatus } from './importRowState'

interface ImportProfile {
  key: string
  name: string
}

interface ImportSource {
  status: ImportStatus
  busy: boolean
  error: string
  ok: string
  runImport: () => Promise<void>
  openAccess: () => Promise<void>
  checkAgain: () => void
}

interface ImportProfilePickerProps {
  label: string
  profiles: ImportProfile[]
  selectedKey: string
  busy: boolean
  onChange: (key: string) => void
}

export interface BrowserImportRowProps {
  recheckMissing: boolean
}

interface ImportRowProps extends BrowserImportRowProps {
  browser: string
  source: ImportSource
  found: string | null
  checkingText: string
  missingText: string
  accessText: string
  profilePicker?: ReactNode
}

export function ImportProfilePicker({ label, profiles, selectedKey, busy, onChange }: ImportProfilePickerProps): ReactNode {
  if (profiles.length < 2) {
    return null
  }
  return (
    <FormRow label={t('Profile')}>
      <PopUpButton aria-label={label} value={selectedKey} disabled={busy} onChange={(event) => onChange(event.target.value)}>
        {profiles.map((profile) => (
          <option key={profile.key} value={profile.key}>
            {profile.name}
          </option>
        ))}
      </PopUpButton>
    </FormRow>
  )
}

function subtitleFor(state: ImportRowState, props: ImportRowProps): string {
  if (state === 'imported') {
    return props.source.ok
  }
  if (state === 'missing') {
    return props.missingText
  }
  if (state === 'needs-access') {
    return props.accessText
  }
  if (state === 'access-opened' || state === 'unreadable' || state === 'import-failed') {
    return props.source.error
  }
  if (state === 'ready') {
    return t('Found {items}.', { items: props.found ?? '' })
  }
  return props.checkingText
}

export function ImportRow(props: ImportRowProps): ReactNode {
  const { browser, source, found, profilePicker, recheckMissing } = props
  const [accessOpened, setAccessOpened] = useState(false)
  const state = importRowState({
    status: source.status,
    hasCounts: found !== null,
    imported: source.ok !== '',
    hasError: source.error !== '',
    accessOpened
  })

  const openAccess = async (): Promise<void> => {
    await source.openAccess()
    setAccessOpened(true)
  }

  const canCheckAgain =
    state === 'access-opened' ||
    state === 'unreadable' ||
    state === 'import-failed' ||
    (state === 'missing' && recheckMissing)

  let control: ReactNode = null
  if (state === 'imported') {
    control = <span className="import-row-value">{t('Imported')}</span>
  } else if (state === 'ready') {
    control = (
      <Button small disabled={source.busy} onClick={() => void source.runImport()}>
        {t('Import')}
      </Button>
    )
  } else if (state === 'needs-access') {
    control = (
      <Button small onClick={() => void openAccess()}>
        {t('Open System Settings')}
      </Button>
    )
  } else if (canCheckAgain) {
    control = (
      <Button small onClick={source.checkAgain}>
        {t('Check again')}
      </Button>
    )
  }

  let className = 'import-row'
  if (state === 'import-failed') {
    className += ' has-error'
  }

  return (
    <div className={className} data-import-state={state}>
      <FormGroup>
        {profilePicker}
        <FormRow label={browser} sub={subtitleFor(state, props)}>
          {control}
        </FormRow>
      </FormGroup>
    </div>
  )
}
