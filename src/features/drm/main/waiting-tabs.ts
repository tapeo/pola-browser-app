import type { WebContents } from 'electron'

import { withOwnerTab } from '@/features/tabs/main'

import type { DrmWarningReason } from '../shared/contract'
import { drmSiteKey } from './site-preference'

export interface WaitingTab {
  webContents: WebContents
  url: string
  reason: DrmWarningReason
  keySystem: string
}

export interface WaitingTabs {
  add(tabId: string, tab: WaitingTab): void
  remove(tabId: string): void
  release(resume: (tabId: string, tab: WaitingTab) => void): void
}

export function createWaitingTabs(): WaitingTabs {
  const waiting = new Map<string, WaitingTab>()
  return {
    add: (tabId, tab) => {
      waiting.set(tabId, tab)
    },
    remove: (tabId) => {
      waiting.delete(tabId)
    },
    release: (resume) => {
      for (const [tabId, tab] of [...waiting]) {
        waiting.delete(tabId)
        if (tab.webContents.isDestroyed()) {
          continue
        }
        const currentUrl = tab.webContents.getURL()
        if (drmSiteKey(currentUrl) !== drmSiteKey(tab.url)) {
          continue
        }
        withOwnerTab(tab.webContents.id, () => resume(tabId, { ...tab, url: currentUrl }))
      }
    }
  }
}
