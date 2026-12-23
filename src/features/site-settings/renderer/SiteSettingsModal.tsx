import { useEffect, useRef, useState } from 'react'

import type { ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { Button, IconButton, PopUpButton, Switch } from '@/shared/renderer/ui/components'

import './site-settings.css'

export function SiteSettingsModal({ view }: { view: ViewState }) {
  const settings = view.siteSettings ?? null
  const closeRef = useRef<HTMLButtonElement | null>(null)
  const [runningAction, setRunningAction] = useState('')

  const open = settings !== null
  let currentTabId = ''
  let currentOrigin = ''
  if (settings) {
    currentTabId = settings.tabId
    currentOrigin = settings.origin
  }

  useEffect(() => {
    if (open) {
      closeRef.current?.focus()
    }
  }, [open, currentTabId, currentOrigin])

  useEffect(() => {
    if (!open) {
      return
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        void invoke('siteSettings.close', {})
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
    void invoke('siteSettings.close', {})
  }

  const changeRow = async (sectionId: string, rowId: string, value: boolean | string): Promise<void> => {
    await invoke('siteSettings.setOption', { sectionId, optionId: rowId, value })
  }

  const runRow = async (sectionId: string, rowId: string): Promise<void> => {
    setRunningAction(`${sectionId}-${rowId}`)
    try {
      await invoke('siteSettings.runAction', { sectionId, optionId: rowId })
    } finally {
      setRunningAction('')
    }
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
        {settings.sections.map((section) => (
          <div className="site-settings-section" key={section.id}>
            <div className="site-settings-section-title">{section.title}</div>
            {section.note ? <div className="site-settings-section-note">{section.note}</div> : null}
            <div className="site-settings-rows">
              {section.rows.map((row) => {
                const labelId = `site-settings-${section.id}-${row.id}`
                let control
                if (row.kind === 'action') {
                  control = (
                    <Button
                      small
                      disabled={runningAction === `${section.id}-${row.id}`}
                      onClick={() => void runRow(section.id, row.id)}
                    >
                      {row.actionLabel}
                    </Button>
                  )
                } else if (row.kind === 'switch') {
                  const checked = row.value === true
                  control = (
                    <Switch
                      checked={checked}
                      label={row.title}
                      onChange={(next) => void changeRow(section.id, row.id, next)}
                    />
                  )
                } else {
                  let currentValue = ''
                  if (typeof row.value === 'string') {
                    currentValue = row.value
                  }
                  const options = row.options ?? []
                  control = (
                    <PopUpButton
                      aria-label={row.title}
                      value={currentValue}
                      onChange={(event) => void changeRow(section.id, row.id, event.target.value)}
                    >
                      {options.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </PopUpButton>
                  )
                }
                return (
                  <div
                    className="site-settings-row"
                    key={labelId}
                    data-section-id={section.id}
                    data-row-id={row.id}
                  >
                    <div className="site-settings-row-text">
                      <span className="site-settings-row-title">{row.title}</span>
                      {row.note ? <span className="site-settings-row-note">{row.note}</span> : null}
                    </div>
                    {control}
                  </div>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
