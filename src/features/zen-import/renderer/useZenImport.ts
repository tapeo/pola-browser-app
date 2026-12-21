import { useEffect, useState } from 'react'

import { currentPlatformCopy } from '@/shared/renderer/platform'
import { invokeOrThrow } from '@/shared/renderer/pola'
import { currentLocale, t } from '@/shared/renderer/i18n'
import { translate, type Locale } from '@/shared/common/i18n'

import { ZEN_NO_ACCESS } from '../shared/messages'
import type { ZenImportCounts, ZenProfileOption, ZenRunResult, ZenScanResult } from '../shared/types'

export type ZenImportStatus = 'checking' | 'missing' | 'denied' | 'failed' | 'ready'

export interface ZenImport {
  status: ZenImportStatus
  profiles: ZenProfileOption[]
  selectedKey: string
  counts: ZenImportCounts | null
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

export function foundText(counts: ZenImportCounts, locale: Locale = 'en'): string {
  const spaces = countLabel(counts.spaces, 'space', 'spaces', locale)
  const folders = countLabel(counts.folders, 'folder', 'folders', locale)
  const tabs = countLabel(counts.tabs, 'tab', 'tabs', locale)
  return `${spaces}, ${folders}, ${tabs}`
}

export function importedText(counts: ZenImportCounts, skipped: number, locale: Locale = 'en'): string {
  const spaces = countLabel(counts.spaces, 'space', 'spaces', locale)
  const folders = countLabel(counts.folders, 'folder', 'folders', locale)
  const tabs = countLabel(counts.tabs, 'tab', 'tabs', locale)
  let text = translate(locale, 'Imported {spaces}, {folders} and {tabs}.', { spaces, folders, tabs })
  if (skipped === 1) {
    text += ` ${translate(locale, 'Skipped 1 tab that was empty or not a web page.')}`
  } else if (skipped > 1) {
    text += ` ${translate(locale, 'Skipped {count} tabs that were empty or not web pages.', { count: skipped })}`
  }
  return text
}

function toMessage(caught: unknown): string {
  if (caught instanceof Error) {
    return caught.message
  }
  return String(caught)
}

export function useZenImport(): ZenImport {
  const [status, setStatus] = useState<ZenImportStatus>('checking')
  const [profiles, setProfiles] = useState<ZenProfileOption[]>([])
  const [selectedKey, setSelectedKey] = useState('')
  const [counts, setCounts] = useState<ZenImportCounts | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')

  const applyScan = (result: ZenScanResult): void => {
    if (result.status === 'ready') {
      setStatus('ready')
      setProfiles(result.profiles)
      setSelectedKey(result.selectedKey)
      setCounts(result.counts)
      setError('')
      return
    }
    setProfiles([])
    setSelectedKey('')
    setCounts(null)
    setStatus(result.status)
    if (result.status === 'missing') {
      setError(t('Zen Browser data was not found on {device}.', { device: currentPlatformCopy().deviceNoun }))
      return
    }
    if (result.status === 'denied') {
      setError(translate(currentLocale(), ZEN_NO_ACCESS))
      return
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
      const result = (await invokeOrThrow('zenImport.scan', args)) as ZenScanResult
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
      const result = (await invokeOrThrow('zenImport.run', args)) as ZenRunResult
      if (result.status === 'imported') {
        setOk(importedText(result.counts, result.skipped, currentLocale()))
      }
    } catch (caught) {
      setError(toMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  const openAccess = async (): Promise<void> => {
    try {
      await invokeOrThrow('zenImport.openAccessSettings')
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
