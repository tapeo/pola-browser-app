import { useState, type ReactNode } from 'react'

import type { DrmBrowserOption, ViewState } from '@/shared/common/types'
import { t } from '@/shared/renderer/i18n'
import { Button, FormGroup } from '@/shared/renderer/ui/components'
import { Icon } from '@/shared/renderer/ui/Icon'

import {
  parseDrmWarningUrl,
  warningKeySystemLabel,
  type DrmWarningTarget
} from '../shared/contract'
import { DrmActionRow } from './DrmActionRow'
import { useBrowserIcons } from './useBrowserIcons'
import './drm.css'

function explanationFor(target: DrmWarningTarget): string {
  const keySystem = warningKeySystemLabel(target.reason, target.keySystem)
  if (keySystem) {
    return t('This page asked for {keySystem}-protected audio or video.', { keySystem })
  }
  return t('This streaming service uses DRM-protected audio and video.')
}

export function DrmWarningPage({ view }: { view: ViewState }) {
  const target = parseDrmWarningUrl(window.location.href)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [rememberChoice, setRememberChoice] = useState(false)
  const icons = useBrowserIcons()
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
  let title = t('DRM is not supported in this build of Pola')
  let explanation = explanationFor(target)
  if (view.drm?.restartRequired) {
    title = t('Restart Pola to play protected content')
    explanation = t('Pola has downloaded Widevine, which this page needs. Quit Pola and open it again.')
  }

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
    await window.pola.invoke('drm.continue', { tabId: target.tabId, remember: rememberChoice })
  }

  const browserRows = browsers.map((browser) => {
    let status: string | null = null
    if (busy === browser.id) {
      status = t('Opening…')
    }
    let browserIcon: ReactNode = <Icon name="globe" size={20} />
    if (icons[browser.id]) {
      browserIcon = <img src={icons[browser.id]} alt="" />
    }
    return (
      <DrmActionRow
        key={browser.id}
        title={browser.name}
        accessibleLabel={t('Open in {browser}', { browser: browser.name })}
        status={status}
        leading={<span className="drm-row-icon">{browserIcon}</span>}
        disabled={busy !== null}
        onSelect={() => void openInBrowser(browser)}
      />
    )
  })

  let browserSection: ReactNode = <p className="drm-note">{t('No other browser was found on this computer.')}</p>
  if (browserRows.length > 0) {
    browserSection = <FormGroup>{browserRows}</FormGroup>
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
      <Button variant="plain" className="drm-back" onClick={() => void goBack()}>
        <Icon name="back" size={14} />
        {t('Go back')}
      </Button>
    )
  }

  return (
    <main className="drm-root" data-region="content">
      <div className="drm-content">
        <header className="drm-header">
          <span className="drm-icon" aria-hidden="true">
            <Icon name="warning" size={20} />
          </span>
          <div className="drm-heading">
            <h1 className="drm-title">{title}</h1>
            <p className="drm-body">{explanation}</p>
            <p className="drm-address" title={target.url}>{target.url}</p>
          </div>
        </header>
        <section className="drm-section">
          <h2 className="drm-section-title">{t('Open the same URL in another browser')}</h2>
          {browserSection}
          {errorNode}
        </section>
        <section className="drm-section">
          <h2 className="drm-section-title">{t('Or stay in Pola')}</h2>
          <FormGroup>
            <DrmActionRow
              title={t('Continue without DRM')}
              note={t('The page may load, but protected audio and video will not play.')}
              disabled={busy !== null}
              onSelect={() => void continueAnyway()}
            />
          </FormGroup>
          <label className="drm-remember">
            <input
              type="checkbox"
              checked={rememberChoice}
              onChange={(event) => setRememberChoice(event.target.checked)}
            />
            <span>{t('Remember this choice for this site')}</span>
          </label>
        </section>
        {backButton}
      </div>
    </main>
  )
}
