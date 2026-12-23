import type { ReactNode } from 'react'

import { currentLocale, t } from '@/shared/renderer/i18n'
import { ImportProfilePicker, ImportRow, type BrowserImportRowProps } from '@/shared/renderer/import/ImportRow'
import { currentPlatformCopy } from '@/shared/renderer/platform'

import { foundText, useZenImport } from './useZenImport'

export function ZenImportRow({ recheckMissing }: BrowserImportRowProps): ReactNode {
  const source = useZenImport()

  let found: string | null = null
  if (source.counts) {
    found = foundText(source.counts, currentLocale())
  }

  return (
    <ImportRow
      browser="Zen Browser"
      source={source}
      found={found}
      checkingText={t('Looking for Zen Browser data...')}
      missingText={t('Not found on {device}.', { device: currentPlatformCopy().deviceNoun })}
      accessText={t('To import from {browser}, let Pola read data from other apps.', { browser: 'Zen Browser' })}
      recheckMissing={recheckMissing}
      profilePicker={
        <ImportProfilePicker
          label={t('Zen profile')}
          profiles={source.profiles}
          selectedKey={source.selectedKey}
          busy={source.busy}
          onChange={source.changeProfile}
        />
      }
    />
  )
}
