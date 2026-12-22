import { useEffect, useRef, useState } from 'react'

import type { ViewState } from '@/shared/common/types'
import { invoke, invokeOrThrow } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { IconButton } from '@/shared/renderer/ui/components'

import './site-settings.css'

interface SourceView {
  id: string
  name: string
  kind: 'screen' | 'window'
  thumbnail: string
  appIcon: string
}

export function ScreenSharePicker({ view }: { view: ViewState }) {
  const picker = view.screenSharePicker ?? null
  const open = picker !== null
  const closeRef = useRef<HTMLButtonElement | null>(null)
  const [sources, setSources] = useState<SourceView[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (open) {
      closeRef.current?.focus()
      setSources(null)
      setError('')
      let cancelled = false
      invokeOrThrow('siteSettings.listSources', {})
        .then((result) => {
          if (cancelled) {
            return
          }
          if (Array.isArray(result)) {
            setSources(result as SourceView[])
            return
          }
          setSources([])
        })
        .catch(() => {
          if (cancelled) {
            return
          }
          setError(t('Could not list screens and windows.'))
          setSources([])
        })
      return () => {
        cancelled = true
      }
    }
    return undefined
  }, [open])

  useEffect(() => {
    if (!open) {
      return
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        void invoke('siteSettings.cancelPick', {})
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  if (!picker) {
    return null
  }

  const cancel = (): void => {
    void invoke('siteSettings.cancelPick', {})
  }

  const choose = (sourceId: string): void => {
    void invoke('siteSettings.chooseSource', { sourceId })
  }

  let screens: SourceView[] = []
  let windows: SourceView[] = []
  if (sources) {
    screens = sources.filter((source) => source.kind === 'screen')
    windows = sources.filter((source) => source.kind === 'window')
  }

  const renderSource = (source: SourceView) => (
    <button
      type="button"
      className="screen-picker-item"
      key={source.id}
      onClick={() => choose(source.id)}
    >
      <div className="screen-picker-thumb">
        {source.thumbnail ? <img src={source.thumbnail} alt="" /> : null}
      </div>
      <div className="screen-picker-name">
        {source.appIcon ? <img src={source.appIcon} alt="" /> : null}
        <span>{source.name}</span>
      </div>
    </button>
  )

  return (
    <div className="site-settings-scrim" onClick={cancel}>
      <div
        className="site-settings-modal screen-picker-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="screen-picker-title"
        onClick={(event) => {
          event.stopPropagation()
        }}
      >
        <div className="site-settings-header">
          <div id="screen-picker-title" className="site-settings-title">
            {t('Share your screen')}
          </div>
          <IconButton ref={closeRef} small icon="close" label={t('Close')} onClick={cancel} />
        </div>
        <div className="screen-picker-body">
          <div className="screen-picker-message">{t('Choose a screen or window to share.')}</div>
          {sources === null ? (
            <div className="screen-picker-message">{t('Loading screens and windows…')}</div>
          ) : null}
          {error ? <div className="screen-picker-message">{error}</div> : null}
          {sources !== null && !error && sources.length === 0 ? (
            <div className="screen-picker-message">{t('No screens or windows available.')}</div>
          ) : null}
          {screens.length > 0 ? (
            <div className="screen-picker-group">
              <div className="screen-picker-group-title">{t('Screens')}</div>
              <div className="screen-picker-grid">{screens.map(renderSource)}</div>
            </div>
          ) : null}
          {windows.length > 0 ? (
            <div className="screen-picker-group">
              <div className="screen-picker-group-title">{t('Windows')}</div>
              <div className="screen-picker-grid">{windows.map(renderSource)}</div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
