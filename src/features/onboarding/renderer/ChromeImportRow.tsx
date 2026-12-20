import type { ReactNode } from 'react'

import { Button, FormGroup, FormRow, PopUpButton } from '@/shared/renderer/ui/components'
import { foundText, useChromeImport } from '@/features/chrome-import/renderer'

export function ChromeImportRow() {
  const chromeImport = useChromeImport()
  const { profiles, selectedKey, counts, busy, error, ok } = chromeImport

  let subtitle = 'Looking for Chrome bookmarks...'
  if (ok) {
    subtitle = ok
  } else if (error) {
    subtitle = error
  } else if (counts) {
    subtitle = `Found ${foundText(counts)}.`
  }

  let control: ReactNode = null
  if (ok) {
    control = <span className="welcome-value">Imported</span>
  } else if (error) {
    control = (
      <Button small onClick={chromeImport.checkAgain}>
        Check again
      </Button>
    )
  } else if (counts) {
    control = (
      <Button small disabled={busy} onClick={() => void chromeImport.runImport()}>
        Import
      </Button>
    )
  }

  let profileRow: ReactNode = null
  if (profiles.length > 1) {
    profileRow = (
      <FormRow label="Profile">
        <PopUpButton
          aria-label="Chrome profile"
          value={selectedKey}
          disabled={busy}
          onChange={(event) => chromeImport.changeProfile(event.target.value)}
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
        <FormRow label="Chrome" sub={subtitle}>
          {control}
        </FormRow>
      </FormGroup>
    </div>
  )
}
