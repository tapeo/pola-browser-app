import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { MemorySnapshot, MemoryTabUsage, ViewState } from '@/shared/common/types'
import { invoke, invokeOrThrow } from '@/shared/renderer/pola'
import { currentLocale, t } from '@/shared/renderer/i18n'
import { currentPlatformCopy } from '@/shared/renderer/platform'
import { Button, FormGroup, IconButton, SectionHeader } from '@/shared/renderer/ui/components'
import { Icon } from '@/shared/renderer/ui/Icon'
import { formatMemory } from '../shared/memory'
import { MEMORY_SECTION_REFRESH_MS } from './useMemorySnapshot'

function tabLabel(entry: MemoryTabUsage): string {
  if (entry.tabCount > 1) {
    return `${entry.title} (+${entry.tabCount - 1})`
  }
  return entry.title
}

function TabIcon({ favicon }: { favicon: string }): ReactNode {
  if (favicon) {
    return <img src={favicon} alt="" />
  }
  return <Icon name="globe" size={14} />
}

export function MemorySection({ view }: { view: ViewState }) {
  const [snapshot, setSnapshot] = useState<MemorySnapshot | null>(null)
  const [error, setError] = useState('')
  const [refreshToken, setRefreshToken] = useState(0)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      if (document.visibilityState !== 'visible') {
        return
      }
      try {
        const next = (await invokeOrThrow('memory.snapshot', { includeTabs: true })) as MemorySnapshot
        if (!cancelled) {
          setSnapshot(next)
          setError('')
        }
      } catch (caught) {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : String(caught))
        }
      }
    }
    void load()
    const timer = window.setInterval(() => {
      void load()
    }, MEMORY_SECTION_REFRESH_MS)
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void load()
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [refreshToken])

  const refresh = () => {
    setRefreshToken((token) => token + 1)
  }

  const unloadTabs = async (tabIds: string[]) => {
    for (const tabId of tabIds) {
      await invoke('tabs.unload', { tabId })
    }
    refresh()
  }

  const unloadInactive = async () => {
    await invoke('memory.unloadInactive')
    refresh()
  }

  const openTab = async (tabId: string) => {
    await invoke('tabs.activate', { tabId })
    await invoke('shell.closeSettings')
  }

  let errorBox: ReactNode = null
  if (error) {
    errorBox = <div className="settings-error">{error}</div>
  }

  let content: ReactNode = null
  if (snapshot) {
    const maxBytes = snapshot.tabs.length > 0 ? snapshot.tabs[0].bytes : 0
    let rowsNode: ReactNode = (
      <div className="stats-empty">
        <div className="stats-empty-title">{t('No loaded tabs')}</div>
        <div className="stats-empty-text">{t('Open a tab to see how much memory each one uses.')}</div>
      </div>
    )
    if (snapshot.tabs.length > 0) {
      rowsNode = (
        <FormGroup>
          {snapshot.tabs.map((entry) => {
            const label = tabLabel(entry)
            const primaryTabId = entry.tabIds[0]
            const active = entry.tabIds.includes(view.activeTabId ?? '') || entry.active
            const docked = entry.tabIds.includes(view.panelTabId ?? '')
            const canUnload = !active && !docked && !entry.audible
            let width = '0%'
            if (maxBytes > 0) {
              width = `${Math.max(0, Math.min(100, (entry.bytes / maxBytes) * 100))}%`
            }
            let unloadNode: ReactNode = null
            if (canUnload) {
              unloadNode = (
                <span className="memory-row-unload">
                  <IconButton
                    small
                    icon="minus"
                    label={t('Unload {label}', { label })}
                    title={t('Unload {label}', { label })}
                    onClick={() => void unloadTabs(entry.tabIds)}
                  />
                </span>
              )
            }
            return (
              <div className="stats-site" key={primaryTabId}>
                <span className="stats-site-icon">
                  <TabIcon favicon={entry.favicon} />
                </span>
                <button
                  type="button"
                  className="memory-row-title"
                  title={label}
                  onClick={() => void openTab(primaryTabId)}
                >
                  {label}
                </button>
                <span className="stats-site-track">
                  <span className="stats-site-fill" style={{ width }} />
                </span>
                <span className="stats-site-time">{formatMemory(entry.bytes, currentLocale())}</span>
                {unloadNode}
              </div>
            )
          })}
        </FormGroup>
      )
    }
    let inactiveNote = t('{count} inactive tabs', { count: snapshot.inactiveTabs })
    if (snapshot.inactiveTabs === 1) {
      inactiveNote = t('{count} inactive', { count: snapshot.inactiveTabs })
    }
    content = (
      <>
        <div className="stats-tiles">
          <div className="stats-tile">
            <div className="stats-tile-caption">{t('Total')}</div>
            <div className="stats-tile-value" title={t('Estimated across Pola processes')}>
              {formatMemory(snapshot.totalBytes, currentLocale())}
            </div>
          </div>
          <div className="stats-tile">
            <div className="stats-tile-caption">{t('Loaded tabs')}</div>
            <div className="stats-tile-value">{snapshot.loadedTabs}</div>
            <div className="stats-tile-note">{inactiveNote}</div>
          </div>
          <div className="stats-tile">
            <div className="stats-tile-caption">{t('Browser & GPU')}</div>
            <div className="stats-tile-value">{formatMemory(snapshot.browserBytes, currentLocale())}</div>
          </div>
        </div>
        <SectionHeader>{t('Loaded tabs')}</SectionHeader>
        {rowsNode}
      </>
    )
  }

  let unloadControl = <span />
  if (snapshot) {
    unloadControl = (
      <Button small disabled={snapshot.inactiveTabs === 0} onClick={() => void unloadInactive()}>
        {t('Unload inactive tabs ({count})', { count: snapshot.inactiveTabs })}
      </Button>
    )
  }

  return (
    <div className="settings-section">
      <h2>{t('Memory')}</h2>
      <p className="settings-hint">
        {t('Estimated memory used by Pola processes on {device}, not the {monitor} footprint.', { device: currentPlatformCopy().deviceNoun, monitor: currentPlatformCopy().taskMonitor })}
      </p>
      <div className="stats-controls">{unloadControl}</div>
      {errorBox}
      {content}
    </div>
  )
}
