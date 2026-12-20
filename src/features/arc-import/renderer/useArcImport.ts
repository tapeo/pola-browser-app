import { useEffect, useState } from 'react'

import { currentRendererPlatform } from '@/shared/renderer/platform'
import { invokeOrThrow } from '@/shared/renderer/pola'

import { arcNotFoundMessage } from '../shared/messages'
import type {
  ArcImportCounts,
  ArcProfileOption,
  ArcRunResult,
  ArcScanResult
} from '../shared/types'

export type ArcImportStatus = 'checking' | 'missing' | 'failed' | 'ready'

export interface ArcImport {
  status: ArcImportStatus
  profiles: ArcProfileOption[]
  selectedKey: string
  counts: ArcImportCounts | null
  busy: boolean
  error: string
  ok: string
  scan: (profileKey?: string) => Promise<void>
  runImport: () => Promise<void>
  changeProfile: (key: string) => void
  checkAgain: () => void
}

function countLabel(count: number, singular: string, plural: string): string {
  if (count === 1) {
    return `${count} ${singular}`
  }
  return `${count} ${plural}`
}

export function foundText(counts: ArcImportCounts): string {
  const spaces = countLabel(counts.spaces, 'space', 'spaces')
  const folders = countLabel(counts.folders, 'folder', 'folders')
  const tabs = countLabel(counts.tabs, 'tab', 'tabs')
  let text = `${spaces}, ${folders}, ${tabs}`
  if (counts.favorites > 0) {
    text += `, ${countLabel(counts.favorites, 'favorite', 'favorites')}`
  }
  return text
}

export function importedText(counts: ArcImportCounts, skipped: number, truncated: number): string {
  const spaces = countLabel(counts.spaces, 'space', 'spaces')
  const folders = countLabel(counts.folders, 'folder', 'folders')
  const tabs = countLabel(counts.tabs, 'tab', 'tabs')
  let text = `Imported ${spaces}, ${folders} and ${tabs}.`
  if (counts.favorites > 0) {
    const favorites = countLabel(counts.favorites, 'favorite', 'favorites')
    text = `Imported ${spaces}, ${folders}, ${tabs} and ${favorites}.`
  }
  if (skipped === 1) {
    text += ' Skipped 1 tab that was a duplicate or not a web page.'
  } else if (skipped > 1) {
    text += ` Skipped ${skipped} tabs that were duplicates or not web pages.`
  }
  if (truncated > 0) {
    text += ` ${truncated} more were left out because Pola imports up to 2,000 at a time.`
  }
  return text
}

function toMessage(caught: unknown): string {
  if (caught instanceof Error) {
    return caught.message
  }
  return String(caught)
}

export function useArcImport(): ArcImport {
  const [status, setStatus] = useState<ArcImportStatus>('checking')
  const [profiles, setProfiles] = useState<ArcProfileOption[]>([])
  const [selectedKey, setSelectedKey] = useState('')
  const [counts, setCounts] = useState<ArcImportCounts | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')

  const applyScan = (result: ArcScanResult): void => {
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
      setError(arcNotFoundMessage(currentRendererPlatform()))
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
      const result = (await invokeOrThrow('arcImport.scan', args)) as ArcScanResult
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
      const result = (await invokeOrThrow('arcImport.run', args)) as ArcRunResult
      if (result.status === 'imported') {
        setOk(importedText(result.counts, result.skipped, result.truncated))
      }
    } catch (caught) {
      setError(toMessage(caught))
    } finally {
      setBusy(false)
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

  return { status, profiles, selectedKey, counts, busy, error, ok, scan, runImport, changeProfile, checkAgain }
}
