import type { ReactNode } from 'react'

import { currentLocale, t } from '@/shared/renderer/i18n'
import { Button, FormGroup, FormRow } from '@/shared/renderer/ui/components'

import { foundText, useSafariImport } from './useSafariImport'

export function SafariImportGroup() {
  const safariImport = useSafariImport()
  const { status, counts, busy, error, ok } = safariImport

  let value = t('Not available')
  if (counts) {
    value = foundText(counts, currentLocale())
  } else if (busy || status === 'checking') {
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
      <Button small disabled={busy} onClick={() => void safariImport.openAccess()}>
        {t('Open System Settings')}
      </Button>
    )
  }
  const importDisabled = busy || !counts

  return (
    <div>
      <FormGroup>
        <FormRow label="Safari">
          <span className="settings-row-value">{value}</span>
        </FormRow>
      </FormGroup>
      {okBanner}
      {errorBanner}
      <div className="settings-toolbar">
        <Button variant="primary" disabled={importDisabled} onClick={() => void safariImport.runImport()}>
          {t('Import from Safari')}
        </Button>
        <Button small disabled={busy} onClick={safariImport.checkAgain}>
          {t('Check again')}
        </Button>
        {accessButton}
      </div>
    </div>
  )
}
