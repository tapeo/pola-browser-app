import { useState, type ReactNode } from 'react'

import type { DrmBrowserOption, ViewState } from '@/shared/common/types'
import { t } from '@/shared/renderer/i18n'
import { Button } from '@/shared/renderer/ui/components'
import { Icon } from '@/shared/renderer/ui/Icon'

import {
  canContinueFromWarning,
  parseDrmWarningUrl,
  warningKeySystemLabel,
  type DrmWarningTarget
} from '../shared/contract'
import './drm.css'

function explanationFor(target: DrmWarningTarget): string {
  const keySystem = warningKeySystemLabel(target.reason, target.keySystem)
  if (keySystem) {
    return t('This page asked for {keySystem}-protected media. This build of Pola does not support DRM playback.', { keySystem })
  }
  return t('This site is a known streaming service that uses DRM-protected media. This build of Pola does not support DRM playback.')
}

export function DrmWarningPage({ view }: { view: ViewState }) {
  const target = parseDrmWarningUrl(window.location.href)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  if (!target) {
    return null
  }
  const tab = view.tabs[target.tabId]
  let canGoBack = false
  if (tab && tab.runtime.canGoBack) {
    canGoBack = true
  }
  let browsers: DrmBrowserOption[] = []
  if (view.drm) {
    browsers = view.drm.browsers
  }
  const canContinue = canContinueFromWarning(target.reason)

  const openInBrowser = async (browser: DrmBrowserOption): Promise<void> => {
    setBusy(browser.id)
    setError(null)
    const result = await window.pola.invoke('drm.openInBrowser', {
      tabId: target.tabId,
      browserId: browser.id
    })
    if (!result.ok || result.result !== true) {
      setError(t('Could not open {browser}.', { browser: browser.name }))
    }
    setBusy(null)
  }

  const goBack = async (): Promise<void> => {
    await window.pola.invoke('drm.back', { tabId: target.tabId })
  }

  const continueAnyway = async (): Promise<void> => {
    await window.pola.invoke('drm.continue', { tabId: target.tabId })
  }

  const browserButtons = browsers.map((browser, index) => {
    let variant: 'normal' | 'primary' = 'normal'
    if (index === 0) {
      variant = 'primary'
    }
    let label = t('Open in {browser}', { browser: browser.name })
    if (busy === browser.id) {
      label = t('Opening…')
    }
    return (
      <Button key={browser.id} variant={variant} disabled={busy !== null} onClick={() => void openInBrowser(browser)}>
        {label}
      </Button>
    )
  })

  let browserSection: ReactNode = <p className="drm-note">{t('No other browser was found on this computer.')}</p>
  if (browserButtons.length > 0) {
    browserSection = <div className="drm-browsers">{browserButtons}</div>
  }
  let errorNode: ReactNode = null
  if (error) {
    errorNode = (
      <p className="drm-error" role="alert">
        {error}
      </p>
    )
  }
  let backButton: ReactNode = null
  if (canGoBack) {
    backButton = (
      <Button variant="normal" onClick={() => void goBack()}>
        {t('Go back')}
      </Button>
    )
  }
  let continueSection: ReactNode = null
  if (canContinue) {
    continueSection = (
      <div className="drm-continue">
        <Button variant="plain" onClick={() => void continueAnyway()}>
          {t('Continue without DRM')}
        </Button>
        <p className="drm-note">{t('The page may load, but protected audio and video will not play.')}</p>
      </div>
    )
  }

  return (
    <div className="drm-root" data-region="content">
      <div className="drm-card">
        <div className="drm-header">
          <span className="drm-icon" aria-hidden="true">
            <Icon name="warning" size={20} />
          </span>
          <div className="drm-heading">
            <h1 className="drm-title">{t('DRM is not supported in this build of Pola')}</h1>
            <p className="drm-body">{explanationFor(target)}</p>
          </div>
        </div>
        <div className="drm-address">{target.url}</div>
        <section className="drm-section">
          <div className="drm-section-title">{t('Open the same URL in another browser')}</div>
          {browserSection}
          {errorNode}
        </section>
        <div className="drm-actions">
          {backButton}
          {continueSection}
        </div>
      </div>
    </div>
  )
}
