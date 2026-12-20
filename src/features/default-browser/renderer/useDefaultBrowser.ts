import { useEffect, useState } from 'react'

import { platformCopy, type PolaPlatform } from '@/shared/common/platform'
import { invokeOrThrow } from '@/shared/renderer/pola'
import { currentRendererPlatform } from '@/shared/renderer/platform'

import type { DefaultBrowserStatus } from '../shared/types'

export const INITIAL_DEFAULT_BROWSER_STATUS: DefaultBrowserStatus = { state: 'checking', currentName: null }

export function subtitleFor(
  status: DefaultBrowserStatus,
  waiting: boolean,
  error: boolean,
  platform: PolaPlatform = currentRendererPlatform()
): string {
  const copy = platformCopy(platform)
  if (error) {
    return `${copy.osName} did not accept the change. Try again.`
  }
  if (status.state === 'checking') {
    return 'Checking...'
  }
  if (status.state === 'default') {
    return 'Pola opens links from other apps.'
  }
  if (status.state === 'outside-applications') {
    return 'Move Pola to the Applications folder to make it your default browser.'
  }
  if (status.state === 'unavailable') {
    return 'Available only in the installed app.'
  }
  if (waiting) {
    if (platform === 'darwin') {
      return 'Choose Pola in the macOS dialog to finish.'
    }
    return `Choose Pola in ${copy.systemSettings} to finish.`
  }
  if (status.currentName) {
    return `Links from other apps open in ${status.currentName}.`
  }
  return 'Links from other apps open in another browser.'
}

export interface DefaultBrowser {
  status: DefaultBrowserStatus
  waiting: boolean
  error: boolean
  makeDefault: () => Promise<void>
}

export function useDefaultBrowser(): DefaultBrowser {
  const [status, setStatus] = useState<DefaultBrowserStatus>(INITIAL_DEFAULT_BROWSER_STATUS)
  const [requesting, setRequesting] = useState(false)
  const [awaitingDialog, setAwaitingDialog] = useState(false)
  const [error, setError] = useState(false)

  const refresh = async (): Promise<void> => {
    try {
      const next = (await invokeOrThrow('defaultBrowser.status')) as DefaultBrowserStatus
      setStatus(next)
      setError(false)
    } catch (caught) {
      console.error('[pola] default browser status failed', caught)
    }
  }

  useEffect(() => {
    void refresh()
    const handleFocus = (): void => {
      setAwaitingDialog(false)
      void refresh()
    }
    window.addEventListener('focus', handleFocus)
    return () => {
      window.removeEventListener('focus', handleFocus)
    }
  }, [])

  const makeDefault = async (): Promise<void> => {
    setRequesting(true)
    setAwaitingDialog(false)
    setError(false)
    try {
      const accepted = (await invokeOrThrow('defaultBrowser.set')) as boolean
      if (!accepted) {
        setError(true)
        setRequesting(false)
        return
      }
      setAwaitingDialog(true)
      setRequesting(false)
      await refresh()
    } catch {
      setError(true)
      setRequesting(false)
    }
  }

  const waiting = requesting || awaitingDialog
  return { status, waiting, error, makeDefault }
}
