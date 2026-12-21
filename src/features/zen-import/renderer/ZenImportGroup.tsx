import type { ReactNode } from 'react'

import { currentLocale, t } from '@/shared/renderer/i18n'
import { Button, FormGroup, FormRow, PopUpButton } from '@/shared/renderer/ui/components'

import { foundText, useZenImport } from './useZenImport'

export function ZenImportGroup() {
  const zenImport = useZenImport()
  const { status, profiles, selectedKey, counts, busy, error, ok } = zenImport

  let profileRow: ReactNode = null
  if (profiles.length > 1) {
    profileRow = (
      <FormRow label={t('Zen profile')}>
        <PopUpButton
          aria-label={t('Zen profile')}
          value={selectedKey}
          disabled={busy}
          onChange={(event) => zenImport.changeProfile(event.target.value)}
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

  let value = t('Not available')
  if (counts) {
    value = foundText(counts, currentLocale())
  } else if (busy) {
    value = t('Checking...')
  }

  let errorBanner: ReactNode = null
  if (error) {
    errorBanner = <div className="settings-error">{error}</div>
  }
  let okBanner: ReactNode = null
  if (ok) {
    okBanner = <div className="settings-ok">{ok}</div>
  }
  let accessButton: ReactNode = null
  if (status === 'denied') {
    accessButton = (
      <Button small disabled={busy} onClick={() => void zenImport.openAccess()}>
        {t('Open System Settings')}
      </Button>
    )
  }
  const importDisabled = busy || !counts

  return (
    <div>
      <FormGroup>
        {profileRow}
        <FormRow label="Zen Browser">
          <span className="settings-row-value">{value}</span>
        </FormRow>
      </FormGroup>
      {okBanner}
      {errorBanner}
      <div className="settings-toolbar">
        <Button variant="primary" disabled={importDisabled} onClick={() => void zenImport.runImport()}>
          {t('Import from Zen')}
        </Button>
        <Button small disabled={busy} onClick={zenImport.checkAgain}>
          {t('Check again')}
        </Button>
        {accessButton}
      </div>
    </div>
  )
}
