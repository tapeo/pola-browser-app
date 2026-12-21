import { useEffect, useState } from 'react'

import { invokeOrThrow } from '@/shared/renderer/pola'
import { currentLocale } from '@/shared/renderer/i18n'
import { translate, type Locale } from '@/shared/common/i18n'

import { SAFARI_NO_ACCESS, SAFARI_NOT_FOUND, safariErrorMessage } from '../shared/messages'
import type { SafariImportCounts, SafariRunResult, SafariScanResult } from '../shared/types'

export type SafariImportStatus = 'checking' | 'missing' | 'denied' | 'failed' | 'ready'

export interface SafariImport {
  status: SafariImportStatus
  counts: SafariImportCounts | null
  busy: boolean
  error: string
  ok: string
  spaceName: string
  scan: () => Promise<void>
  runImport: () => Promise<void>
  openAccess: () => Promise<void>
  checkAgain: () => void
}

function countLabel(count: number, singular: string, plural: string, locale: Locale = 'en'): string {
  if (count === 1) {
    return translate(locale, `{count} ${singular}`, { count })
  }
  return translate(locale, `{count} ${plural}`, { count })
}

export function foundText(counts: SafariImportCounts, locale: Locale = 'en'): string {
  const bookmarks = countLabel(counts.bookmarks, 'bookmark', 'bookmarks', locale)
  const folders = countLabel(counts.folders, 'folder', 'folders', locale)
  return `${bookmarks}, ${folders}`
}

export function importedText(counts: SafariImportCounts, skipped: number, truncated: number, spaceName: string, locale: Locale = 'en'): string {
  const bookmarks = countLabel(counts.bookmarks, 'bookmark', 'bookmarks', locale)
  let text = translate(locale, 'Imported {bookmarks} into the “{space}” space.', { bookmarks, space: spaceName })
  if (counts.folders > 0) {
    const folders = countLabel(counts.folders, 'folder', 'folders', locale)
    text = translate(locale, 'Imported {bookmarks} and {folders} into the “{space}” space.', { bookmarks, folders, space: spaceName })
  }
  if (skipped === 1) {
    text += ` ${translate(locale, 'Skipped 1 bookmark that was a duplicate or not a web page.')}`
  } else if (skipped > 1) {
    text += ` ${translate(locale, 'Skipped {count} bookmarks that were duplicates or not web pages.', { count: skipped })}`
  }
  if (truncated > 0) {
    text += ` ${translate(locale, '{count} more were left out because Pola imports up to 2,000 at a time.', { count: truncated })}`
  }
  return text
}

function toMessage(caught: unknown): string {
  if (caught instanceof Error) {
    return caught.message
  }
  return String(caught)
}

export function useSafariImport(): SafariImport {
  const [status, setStatus] = useState<SafariImportStatus>('checking')
  const [counts, setCounts] = useState<SafariImportCounts | null>(null)
  const [spaceName, setSpaceName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')

  const applyScan = (result: SafariScanResult): void => {
    if (result.status === 'ready') {
      setStatus('ready')
      setCounts(result.counts)
      setSpaceName(result.spaceName)
      setError('')
      return
    }
    setStatus(result.status)
    setCounts(null)
    if (result.status === 'missing') {
      setError(safariErrorMessage(SAFARI_NOT_FOUND, currentLocale()))
      return
    }
    if (result.status === 'denied') {
      setError(safariErrorMessage(SAFARI_NO_ACCESS, currentLocale()))
      return
    }
    setError(result.error)
  }

  const scan = async (): Promise<void> => {
    setBusy(true)
    setOk('')
    setStatus('checking')
    try {
      const result = (await invokeOrThrow('safariImport.scan')) as SafariScanResult
      applyScan(result)
    } catch (caught) {
      setStatus('failed')
      setCounts(null)
      setError(toMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    void scan()
  }, [])

  const runImport = async (): Promise<void> => {
    setBusy(true)
    setOk('')
    setError('')
    try {
      const result = (await invokeOrThrow('safariImport.run')) as SafariRunResult
      if (result.status === 'imported') {
        setOk(importedText(result.counts, result.skipped, result.truncated, result.spaceName, currentLocale()))
      }
    } catch (caught) {
      setError(toMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  const openAccess = async (): Promise<void> => {
    try {
      await invokeOrThrow('safariImport.openAccessSettings')
    } catch (caught) {
      setError(toMessage(caught))
    }
  }

  const checkAgain = (): void => {
    void scan()
  }

  return { status, counts, busy, error, ok, spaceName, scan, runImport, openAccess, checkAgain }
}
