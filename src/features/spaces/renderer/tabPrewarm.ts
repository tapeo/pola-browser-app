import type { PointerEvent } from 'react'
import type { TabView } from '@/shared/common/types'
import { isWebUrl } from '@/shared/common/url'
import { invoke } from '@/shared/renderer/pola'

export const PREWARM_HOVER_MS = 60

const ACTION_SELECTOR = '.tab-action, .strip-tab-action'
const hoverTimers = new Map<string, ReturnType<typeof setTimeout>>()

function needsPrewarm(tab: TabView): boolean {
  if (tab.runtime.loaded || tab.runtime.crashed || tab.inOtherWindow) {
    return false
  }
  return tab.record.previewOf === undefined
}

function hitsAction(target: EventTarget | null): boolean {
  const element = target as { closest?: (selector: string) => unknown } | null
  if (!element || typeof element.closest !== 'function') {
    return false
  }
  return Boolean(element.closest(ACTION_SELECTOR))
}

export function prewarmPointerEnter(tab: TabView): void {
  if (!needsPrewarm(tab) || !isWebUrl(tab.record.url)) {
    return
  }
  const tabId = tab.record.id
  if (hoverTimers.has(tabId)) {
    return
  }
  const timer = setTimeout(() => {
    hoverTimers.delete(tabId)
    void invoke('tabs.preconnect', { tabId })
  }, PREWARM_HOVER_MS)
  hoverTimers.set(tabId, timer)
}

export function prewarmPointerLeave(tabId: string): void {
  const timer = hoverTimers.get(tabId)
  if (!timer) {
    return
  }
  clearTimeout(timer)
  hoverTimers.delete(tabId)
}

export function prewarmPointerDown(event: Pick<PointerEvent, 'button' | 'target'>, tab: TabView): void {
  if (event.button !== 0) {
    return
  }
  if (!needsPrewarm(tab)) {
    return
  }
  if (hitsAction(event.target)) {
    return
  }
  prewarmPointerLeave(tab.record.id)
  void invoke('tabs.prepare', { tabId: tab.record.id })
}
