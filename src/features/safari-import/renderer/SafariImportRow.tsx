import type { ReactNode } from 'react'

import { currentLocale, t } from '@/shared/renderer/i18n'
import { ImportRow, type BrowserImportRowProps } from '@/shared/renderer/import/ImportRow'
import { currentPlatformCopy } from '@/shared/renderer/platform'

import { foundText, useSafariImport } from './useSafariImport'

export function SafariImportRow({ recheckMissing }: BrowserImportRowProps): ReactNode {
  const source = useSafariImport()

  let found: string | null = null
  if (source.counts) {
    found = foundText(source.counts, currentLocale())
  }

  return (
    <ImportRow
      browser="Safari"
      source={source}
      found={found}
      checkingText={t('Looking for Safari bookmarks...')}
      missingText={t('No bookmarks found on {device}.', { device: currentPlatformCopy().deviceNoun })}
      accessText={t('To import your bookmarks, turn on Full Disk Access for Pola.')}
      recheckMissing={recheckMissing}
    />
  )
}
