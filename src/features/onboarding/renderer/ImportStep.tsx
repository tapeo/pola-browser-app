import type { ReactNode } from 'react'
import { invoke } from '@/shared/renderer/pola'
import { currentLocale, t } from '@/shared/renderer/i18n'
import { currentPlatformCapabilities } from '@/shared/renderer/platform'
import { Button, FormGroup, FormRow, PopUpButton } from '@/shared/renderer/ui/components'
import { foundText, useZenImport } from '@/features/zen-import/renderer'
import { foundText as safariFoundText, useSafariImport } from '@/features/safari-import/renderer'

import { ArcImportRow } from './ArcImportRow'
import { ChromeImportRow } from './ChromeImportRow'

function SafariImportRow(): ReactNode {
  const safariImport = useSafariImport()

  let safariSubtitle = t('Looking for Safari bookmarks...')
  if (safariImport.ok) {
    safariSubtitle = safariImport.ok
  } else if (safariImport.error) {
    safariSubtitle = safariImport.error
  } else if (safariImport.counts) {
    safariSubtitle = t('Found {items}.', { items: safariFoundText(safariImport.counts, currentLocale()) })
  }

  let safariControl: ReactNode = null
  if (safariImport.ok) {
    safariControl = <span className="welcome-value">{t('Imported')}</span>
  } else if (safariImport.error) {
    if (safariImport.status === 'denied') {
      safariControl = (
        <Button small disabled={safariImport.busy} onClick={() => void safariImport.openAccess()}>
          {t('Open System Settings')}
        </Button>
      )
    } else {
      safariControl = (
        <Button small onClick={safariImport.checkAgain}>
          {t('Check again')}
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

  let safariClass = 'welcome-import'
  if (safariImport.error) {
    safariClass += ' has-error'
  }

  return (
    <div className={safariClass}>
      <FormGroup>
        <FormRow label="Safari" sub={safariSubtitle}>
          {safariControl}
        </FormRow>
      </FormGroup>
    </div>
  )
}

export function ImportStep(): ReactNode {
  const zenImport = useZenImport()
  const caps = currentPlatformCapabilities()
  const showArc = caps.supportsArcImport
  const showSafari = caps.supportsSafariImport

  let zenSubtitle = t('Looking for Zen Browser data...')
  if (zenImport.ok) {
    zenSubtitle = zenImport.ok
  } else if (zenImport.error) {
    zenSubtitle = zenImport.error
  } else if (zenImport.counts) {
    zenSubtitle = t('Found {items}.', { items: foundText(zenImport.counts, currentLocale()) })
  }

  let zenControl: ReactNode = null
  if (zenImport.ok) {
    zenControl = <span className="welcome-value">{t('Imported')}</span>
  } else if (zenImport.error) {
    if (zenImport.status === 'denied') {
      zenControl = (
        <Button small disabled={zenImport.busy} onClick={() => void zenImport.openAccess()}>
          {t('Open System Settings')}
        </Button>
      )
    } else {
      zenControl = (
        <Button small onClick={zenImport.checkAgain}>
          Check again
        </Button>
      )
    }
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
      <FormRow label={t('Profile')}>
        <PopUpButton
          aria-label={t('Zen profile')}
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

  let zenClass = 'welcome-import'
  if (zenImport.error) {
    zenClass += ' has-error'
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
      {showArc ? <ArcImportRow /> : null}
      <ChromeImportRow />
      {showSafari ? <SafariImportRow /> : null}
      <div className="welcome-license-link">
        <Button variant="plain" small onClick={() => void invoke('shell.openSettings', { section: 'license' })}>
          {t('I already have a license')}
        </Button>
      </div>
    </>
  )
}
