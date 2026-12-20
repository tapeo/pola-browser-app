import type { ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { formatMemory } from '../shared/memory'
import { EMPTY_REFRESH_MS, useMemorySnapshot } from './useMemorySnapshot'

export function EmptyMemoryHint({ view }: { view: ViewState }) {
  const enabled = view.activeTabId === null && !view.htmlFullScreen
  const { snapshot } = useMemorySnapshot({ enabled, includeTabs: false, intervalMs: EMPTY_REFRESH_MS })

  if (!enabled) {
    return null
  }

  let text = 'Memory'
  if (snapshot) {
    let tabsText = `${snapshot.loadedTabs} loaded tabs`
    if (snapshot.loadedTabs === 1) {
      tabsText = '1 loaded tab'
    }
    text = `${formatMemory(snapshot.totalBytes)} \u00b7 ${tabsText}`
  }

  return (
    <button
      type="button"
      className="empty-memory-hint"
      data-testid="empty-memory-hint"
      title="Open memory settings"
      onClick={() => void invoke('shell.openSettings', { section: 'memory' })}
    >
      {text}
    </button>
  )
}
