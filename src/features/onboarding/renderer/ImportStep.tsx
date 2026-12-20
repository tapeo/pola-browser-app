import type { ReactNode } from 'react'
import { invoke } from '@/shared/renderer/pola'
import { Button, FormGroup, FormRow, PopUpButton } from '@/shared/renderer/ui/components'
import { foundText, useZenImport } from '@/features/zen-import/renderer'
import { foundText as safariFoundText, useSafariImport } from '@/features/safari-import/renderer'

import { ArcImportRow } from './ArcImportRow'
import { ChromeImportRow } from './ChromeImportRow'

export function ImportStep(): ReactNode {
  const zenImport = useZenImport()
  const safariImport = useSafariImport()

  let zenSubtitle = 'Looking for Zen Browser data...'
  if (zenImport.ok) {
    zenSubtitle = zenImport.ok
  } else if (zenImport.error) {
    zenSubtitle = zenImport.error
  } else if (zenImport.counts) {
    zenSubtitle = `Found ${foundText(zenImport.counts)}.`
  }

  let zenControl: ReactNode = null
  if (zenImport.ok) {
    zenControl = <span className="welcome-value">Imported</span>
  } else if (zenImport.error) {
    zenControl = (
      <Button small onClick={zenImport.checkAgain}>
        Check again
      </Button>
    )
  } else if (zenImport.counts) {
    zenControl = (
      <Button small disabled={zenImport.busy} onClick={() => void zenImport.runImport()}>
        Import
      </Button>
    )
  }

  let zenProfileRow: ReactNode = null
  if (zenImport.profiles.length > 1) {
    zenProfileRow = (
      <FormRow label="Profile">
        <PopUpButton
          aria-label="Zen profile"
          value={zenImport.selectedKey}
          disabled={zenImport.busy}
          onChange={(event) => zenImport.changeProfile(event.target.value)}
        >
          {zenImport.profiles.map((profile) => (
            <option key={profile.key} value={profile.key}>
              {profile.name}
            </option>
          ))}
        </PopUpButton>
      </FormRow>
    )
  }

  let safariSubtitle = 'Looking for Safari bookmarks...'
  if (safariImport.ok) {
    safariSubtitle = safariImport.ok
  } else if (safariImport.error) {
    safariSubtitle = safariImport.error
  } else if (safariImport.counts) {
    safariSubtitle = `Found ${safariFoundText(safariImport.counts)}.`
  }

  let safariControl: ReactNode = null
  if (safariImport.ok) {
    safariControl = <span className="welcome-value">Imported</span>
  } else if (safariImport.error) {
    if (safariImport.status === 'denied') {
      safariControl = (
        <Button small disabled={safariImport.busy} onClick={() => void safariImport.openAccess()}>
          Open System Settings
        </Button>
      )
    } else {
      safariControl = (
        <Button small onClick={safariImport.checkAgain}>
          Check again
        </Button>
      )
    }
  } else if (safariImport.counts) {
    safariControl = (
      <Button small disabled={safariImport.busy} onClick={() => void safariImport.runImport()}>
        Import
      </Button>
    )
  }

  let zenClass = 'welcome-import'
  if (zenImport.error) {
    zenClass += ' has-error'
  }
  let safariClass = 'welcome-import'
  if (safariImport.error) {
    safariClass += ' has-error'
  }

  return (
    <>
      <div className={zenClass}>
        <FormGroup>
          {zenProfileRow}
          <FormRow label="Zen Browser" sub={zenSubtitle}>
            {zenControl}
          </FormRow>
        </FormGroup>
      </div>
      <ArcImportRow />
      <ChromeImportRow />
      <div className={safariClass}>
        <FormGroup>
          <FormRow label="Safari" sub={safariSubtitle}>
            {safariControl}
          </FormRow>
        </FormGroup>
      </div>
      <div className="welcome-license-link">
        <Button variant="plain" small onClick={() => void invoke('shell.openSettings', { section: 'license' })}>
          I already have a license
        </Button>
      </div>
    </>
  )
}
