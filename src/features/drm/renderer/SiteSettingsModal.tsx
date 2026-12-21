import { useEffect, useRef } from 'react'
import type { ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { IconButton, Switch } from '@/shared/renderer/ui/components'

import './site-settings.css'

export function SiteSettingsModal({ view }: { view: ViewState }) {
  const settings = view.siteSettings ?? null
  const closeRef = useRef<HTMLButtonElement | null>(null)

  const open = settings !== null
  let currentTabId = ''
  let currentSite = ''
  if (settings) {
    currentTabId = settings.tabId
    currentSite = settings.site
  }

  useEffect(() => {
    if (open) {
      closeRef.current?.focus()
    }
  }, [open, currentTabId, currentSite])

  useEffect(() => {
    if (!open) {
      return
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        void invoke('drm.closeSiteSettings')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  if (!settings) {
    return null
  }

  const close = (): void => {
    void invoke('drm.closeSiteSettings')
  }

  const setRemembered = async (next: boolean): Promise<void> => {
    await invoke('drm.setSiteRemembered', { tabId: settings.tabId, remembered: next })
  }

  let note = t('Skip the DRM warning for this site.')
  if (settings.privateProfile) {
    note = t('Skip the DRM warning for this site until private browsing closes.')
  }

  return (
    <div className="site-settings-scrim" onClick={close}>
      <div
        className="site-settings-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="site-settings-title"
        onClick={(event) => {
          event.stopPropagation()
        }}
      >
        <div className="site-settings-header">
          <div id="site-settings-title" className="site-settings-title">
            {t('Settings for {name}', { name: settings.site })}
          </div>
          <IconButton ref={closeRef} small icon="close" label={t('Close')} onClick={close} />
        </div>
        <div className="site-settings-section">
          <div className="site-settings-section-title">{t('Protected content')}</div>
          <div className="site-settings-row">
            <div className="site-settings-row-text">
              <span className="site-settings-row-title">{t('Continue without DRM')}</span>
              <span className="site-settings-row-note">{note}</span>
            </div>
            <Switch
              checked={settings.remembered}
              label={t('Continue without DRM')}
              onChange={(next) => void setRemembered(next)}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
