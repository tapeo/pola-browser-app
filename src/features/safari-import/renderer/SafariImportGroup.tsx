import type { ReactNode } from 'react'

import { Button, FormGroup, FormRow } from '@/shared/renderer/ui/components'

import { foundText, useSafariImport } from './useSafariImport'

export function SafariImportGroup() {
  const safariImport = useSafariImport()
  const { status, counts, busy, error, ok } = safariImport

  let value = 'Not available'
  if (counts) {
    value = foundText(counts)
  } else if (busy || status === 'checking') {
    value = 'Checking...'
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
        Open System Settings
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
          Import from Safari
        </Button>
        <Button small disabled={busy} onClick={safariImport.checkAgain}>
          Check again
        </Button>
        {accessButton}
      </div>
    </div>
  )
}
