import type { ReactNode } from 'react'

import { currentLocale, t } from '@/shared/renderer/i18n'
import { ImportProfilePicker, ImportRow, type BrowserImportRowProps } from '@/shared/renderer/import/ImportRow'
import { currentPlatformCopy } from '@/shared/renderer/platform'

import { foundText, useChromeImport } from './useChromeImport'

export function ChromeImportRow({ recheckMissing }: BrowserImportRowProps): ReactNode {
  const source = useChromeImport()

  let found: string | null = null
  if (source.counts) {
    found = foundText(source.counts, currentLocale())
  }

  return (
    <ImportRow
      browser="Chrome"
      source={source}
      found={found}
      checkingText={t('Looking for Chrome bookmarks...')}
      missingText={t('No bookmarks found on {device}.', { device: currentPlatformCopy().deviceNoun })}
      accessText={t('To import from {browser}, let Pola read data from other apps.', { browser: 'Chrome' })}
      recheckMissing={recheckMissing}
      profilePicker={
        <ImportProfilePicker
          label={t('Chrome profile')}
          profiles={source.profiles}
          selectedKey={source.selectedKey}
          busy={source.busy}
          onChange={source.changeProfile}
        />
      }
    />
  )
}
