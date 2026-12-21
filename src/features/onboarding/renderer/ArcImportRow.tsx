import type { ReactNode } from 'react'

import { currentLocale, t } from '@/shared/renderer/i18n'
import { Button, FormGroup, FormRow, PopUpButton } from '@/shared/renderer/ui/components'
import { foundText, useArcImport } from '@/features/arc-import/renderer'

export function ArcImportRow() {
  const arcImport = useArcImport()
  const { status, profiles, selectedKey, counts, busy, error, ok } = arcImport

  let subtitle = t('Looking for Arc data...')
  if (ok) {
    subtitle = ok
  } else if (error) {
    subtitle = error
  } else if (counts) {
    subtitle = t('Found {items}.', { items: foundText(counts, currentLocale()) })
  }

  let control: ReactNode = null
  if (ok) {
    control = <span className="welcome-value">{t('Imported')}</span>
  } else if (error) {
    if (status === 'denied') {
      control = (
        <Button small disabled={busy} onClick={() => void arcImport.openAccess()}>
          {t('Open System Settings')}
        </Button>
      )
    } else {
      control = (
        <Button small onClick={arcImport.checkAgain}>
          {t('Check again')}
        </Button>
      )
    }
  } else if (counts) {
    control = (
      <Button small disabled={busy} onClick={() => void arcImport.runImport()}>
        {t('Import')}
      </Button>
    )
  }

  let profileRow: ReactNode = null
  if (profiles.length > 1) {
    profileRow = (
      <FormRow label={t('Profile')}>
        <PopUpButton
          aria-label={t('Arc profile')}
          value={selectedKey}
          disabled={busy}
          onChange={(event) => arcImport.changeProfile(event.target.value)}
        >
          {profiles.map((profile) => (
            <option key={profile.key} value={profile.key}>
              {profile.name}
            </option>
          ))}
        </PopUpButton>
      </FormRow>
    )
  }

  let className = 'welcome-import'
  if (error) {
    className += ' has-error'
  }

  return (
    <div className={className}>
      <FormGroup>
        {profileRow}
        <FormRow label="Arc" sub={subtitle}>
          {control}
        </FormRow>
      </FormGroup>
    </div>
  )
}
