import type { WebContents } from 'electron'
import { describe, expect, it, vi } from 'vitest'

import { createWaitingTabs, type WaitingTab } from './waiting-tabs'

vi.mock('@/features/tabs/main', () => ({
  withOwnerTab: (_contentsId: number, fn: () => void) => fn()
}))

function tab(currentUrl: string, destroyed = false): WaitingTab {
  const webContents = { id: 1, isDestroyed: () => destroyed, getURL: () => currentUrl } as unknown as WebContents
  return { webContents, url: 'https://www.netflix.com/title/1', reason: 'domain', keySystem: '' }
}

describe('tabs waiting for Widevine', () => {
  it('resumes each waiting tab once, on its current address', () => {
    const waiting = createWaitingTabs()
    waiting.add('a', tab('https://www.netflix.com/browse'))
    const resumed: string[] = []
    waiting.release((tabId, entry) => resumed.push(`${tabId} ${entry.url}`))
    waiting.release((tabId) => resumed.push(tabId))
    expect(resumed).toEqual(['a https://www.netflix.com/browse'])
  })

  it('leaves alone tabs that were closed, removed or moved to another site', () => {
    const waiting = createWaitingTabs()
    waiting.add('closed', tab('https://www.netflix.com/browse', true))
    waiting.add('moved', tab('https://example.com/'))
    waiting.add('removed', tab('https://www.netflix.com/browse'))
    waiting.remove('removed')
    const resume = vi.fn()
    waiting.release(resume)
    expect(resume).not.toHaveBeenCalled()
  })
})
