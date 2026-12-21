import { useEffect, useState } from 'react'

import { platformCopy, type PolaPlatform } from '@/shared/common/platform'
import { invokeOrThrow } from '@/shared/renderer/pola'
import { translate, type Locale } from '@/shared/common/i18n'
import { currentLocale } from '@/shared/renderer/i18n'
import { currentRendererPlatform } from '@/shared/renderer/platform'

import type { DefaultBrowserStatus } from '../shared/types'

export const INITIAL_DEFAULT_BROWSER_STATUS: DefaultBrowserStatus = { state: 'checking', currentName: null }

export function subtitleFor(
  status: DefaultBrowserStatus,
  waiting: boolean,
  error: boolean,
  platform: PolaPlatform = currentRendererPlatform(),
  locale: Locale = currentLocale()
): string {
  const copy = platformCopy(platform, locale)
  if (error) {
    return translate(locale, '{os} did not accept the change. Try again.', { os: copy.osName })
  }
  if (status.state === 'checking') {
    return translate(locale, 'Checking...')
  }
  if (status.state === 'default') {
    return translate(locale, 'Pola opens links from other apps.')
  }
  if (status.state === 'outside-applications') {
    return translate(locale, 'Move Pola to the Applications folder to make it your default browser.')
  }
  if (status.state === 'unavailable') {
    return translate(locale, 'Available only in the installed app.')
  }
  if (waiting) {
    if (platform === 'darwin') {
      return translate(locale, 'Choose Pola in the macOS dialog to finish.')
    }
    return translate(locale, 'Choose Pola in {settings} to finish.', { settings: copy.systemSettings })
  }
  if (status.currentName) {
    return translate(locale, 'Links from other apps open in {name}.', { name: status.currentName })
  }
  return translate(locale, 'Links from other apps open in another browser.')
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
      setAwaitingDialog(currentRendererPlatform() !== 'linux')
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
