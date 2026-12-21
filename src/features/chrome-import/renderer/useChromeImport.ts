import { useEffect, useState } from 'react'

import { currentRendererPlatform } from '@/shared/renderer/platform'
import { invokeOrThrow } from '@/shared/renderer/pola'
import { currentLocale } from '@/shared/renderer/i18n'
import { translate, type Locale } from '@/shared/common/i18n'

import { CHROME_NO_ACCESS, chromeNotFoundMessage } from '../shared/messages'
import type {
  ChromeImportCounts,
  ChromeProfileOption,
  ChromeRunResult,
  ChromeScanResult
} from '../shared/types'

export type ChromeImportStatus = 'checking' | 'missing' | 'denied' | 'failed' | 'ready'

export interface ChromeImport {
  status: ChromeImportStatus
  profiles: ChromeProfileOption[]
  selectedKey: string
  counts: ChromeImportCounts | null
  busy: boolean
  error: string
  ok: string
  scan: (profileKey?: string) => Promise<void>
  runImport: () => Promise<void>
  openAccess: () => Promise<void>
  changeProfile: (key: string) => void
  checkAgain: () => void
}

function countLabel(count: number, singular: string, plural: string, locale: Locale = 'en'): string {
  if (count === 1) {
    return translate(locale, `{count} ${singular}`, { count })
  }
  return translate(locale, `{count} ${plural}`, { count })
}

export function foundText(counts: ChromeImportCounts, locale: Locale = 'en'): string {
  const bookmarks = countLabel(counts.bookmarks, 'bookmark', 'bookmarks', locale)
  const folders = countLabel(counts.folders, 'folder', 'folders', locale)
  return `${bookmarks}, ${folders}`
}

export function importedText(
  counts: ChromeImportCounts,
  skipped: number,
  truncated: number,
  spaceName: string,
  locale: Locale = 'en'
): string {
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

export function useChromeImport(): ChromeImport {
  const [status, setStatus] = useState<ChromeImportStatus>('checking')
  const [profiles, setProfiles] = useState<ChromeProfileOption[]>([])
  const [selectedKey, setSelectedKey] = useState('')
  const [counts, setCounts] = useState<ChromeImportCounts | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')

  const applyScan = (result: ChromeScanResult): void => {
    if (result.status === 'ready') {
      setStatus('ready')
      setProfiles(result.profiles)
      setSelectedKey(result.selectedKey)
      setCounts(result.counts)
      setError('')
      return
    }
    setCounts(null)
    setStatus(result.status)
    if (result.status === 'missing') {
      setProfiles([])
      setSelectedKey('')
      setError(chromeNotFoundMessage(currentRendererPlatform(), currentLocale()))
      return
    }
    if (result.status === 'denied') {
      setProfiles([])
      setSelectedKey('')
      setError(translate(currentLocale(), CHROME_NO_ACCESS))
      return
    }
    if (result.profiles) {
      setProfiles(result.profiles)
      setSelectedKey(result.selectedKey ?? '')
    } else {
      setProfiles([])
      setSelectedKey('')
    }
    setError(result.error)
  }

  const scan = async (profileKey?: string): Promise<void> => {
    setBusy(true)
    setOk('')
    setStatus('checking')
    let args: { profileKey: string } | undefined
    if (profileKey) {
      args = { profileKey }
    }
    try {
      const result = (await invokeOrThrow('chromeImport.scan', args)) as ChromeScanResult
      applyScan(result)
    } catch (caught) {
      setStatus('failed')
      setProfiles([])
      setSelectedKey('')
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
    let args: { profileKey: string } | undefined
    if (selectedKey) {
      args = { profileKey: selectedKey }
    }
    try {
      const result = (await invokeOrThrow('chromeImport.run', args)) as ChromeRunResult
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
      await invokeOrThrow('chromeImport.openAccessSettings')
    } catch (caught) {
      setError(toMessage(caught))
    }
  }

  const changeProfile = (key: string): void => {
    setSelectedKey(key)
    void scan(key)
  }

  const checkAgain = (): void => {
    let key: string | undefined
    if (selectedKey) {
      key = selectedKey
    }
    void scan(key)
  }

  return { status, profiles, selectedKey, counts, busy, error, ok, scan, runImport, openAccess, changeProfile, checkAgain }
}
