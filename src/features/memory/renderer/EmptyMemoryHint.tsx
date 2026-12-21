import type { ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { currentLocale, t } from '@/shared/renderer/i18n'
import { formatMemory } from '../shared/memory'
import { EMPTY_REFRESH_MS, useMemorySnapshot } from './useMemorySnapshot'

export function EmptyMemoryHint({ view }: { view: ViewState }) {
  const enabled = view.activeTabId === null && !view.htmlFullScreen
  const { snapshot } = useMemorySnapshot({ enabled, includeTabs: false, intervalMs: EMPTY_REFRESH_MS })

  if (!enabled) {
    return null
  }

  let text = t('Memory')
  if (snapshot) {
    let tabsText = t('{count} loaded tabs', { count: snapshot.loadedTabs })
    if (snapshot.loadedTabs === 1) {
      tabsText = t('{count} loaded tab', { count: snapshot.loadedTabs })
    }
    text = `${formatMemory(snapshot.totalBytes, currentLocale())} \u00b7 ${tabsText}`
  }

  return (
    <button
      type="button"
      className="empty-memory-hint"
      data-testid="empty-memory-hint"
      title={t('Open memory settings')}
      onClick={() => void invoke('shell.openSettings', { section: 'memory' })}
    >
      {text}
    </button>
  )
}
