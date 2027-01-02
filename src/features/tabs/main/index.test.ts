import { beforeEach, describe, expect, it, vi } from 'vitest'

const shell = vi.hoisted(() => ({ windowId: 1 }))
const managers = vi.hoisted(() => ({
  list: [] as { windowId: number; findTabIdByWebContentsId: (contentsId: number) => string | null }[]
}))

vi.mock('@/features/shell/main', () => ({
  createBrowserWindow: vi.fn(),
  getCurrentWindowId: () => shell.windowId,
  runWithWindowContext: <T>(windowId: number, fn: () => T): T => {
    const previous = shell.windowId
    shell.windowId = windowId
    try {
      return fn()
    } finally {
      shell.windowId = previous
    }
  },
  withWindow: vi.fn()
}))
vi.mock('@/shared/main/windows-file', () => ({ getSavedWindow: vi.fn(), saveWindowRecord: vi.fn() }))
vi.mock('./devtools', () => ({ toggleDevTools: vi.fn() }))
vi.mock('./manager', () => ({
  TabManager: class {},
  setTabManager: vi.fn(),
  getTabManager: vi.fn(),
  getTabManagerForWindow: vi.fn(),
  getTabManagers: () => managers.list,
  notifyTabManagerCreated: vi.fn(),
  removeTabManager: vi.fn(),
  onTabManagerCreated: vi.fn()
}))

import { withOwnerTab } from './index'

function fakeManager(windowId: number, tabs: Record<number, string>, ownerWindowId?: (tabId: string) => number) {
  return {
    windowId,
    findTabIdByWebContentsId: (contentsId: number) => tabs[contentsId] ?? null,
    getOwnerWindowId: (tabId: string) => {
      if (ownerWindowId) {
        return ownerWindowId(tabId)
      }
      return windowId
    }
  }
}

describe('withOwnerTab', () => {
  beforeEach(() => {
    shell.windowId = 1
    managers.list = []
  })

  it('returns null when no tab owns the contents', () => {
    managers.list = [fakeManager(1, { 10: 'a' })]

    expect(withOwnerTab(99, () => 'unreachable')).toBeNull()
  })

  it('runs in the window of the owning tab, not in the focused one', () => {
    managers.list = [fakeManager(1, { 10: 'main-tab' }), fakeManager(2, { 20: 'second-tab' })]
    shell.windowId = 1

    const seen = withOwnerTab(20, (manager, tabId) => ({
      windowId: manager.windowId,
      tabId,
      current: shell.windowId
    }))

    expect(seen).toEqual({ windowId: 2, tabId: 'second-tab', current: 2 })
    expect(shell.windowId).toBe(1)
  })

  it('works when no window is current, as on exit after the last window closed', () => {
    managers.list = [fakeManager(2, { 20: 'tab' })]
    shell.windowId = 0

    expect(withOwnerTab(20, (_manager, tabId) => tabId)).toBe('tab')
  })

  it('follows the tab to its current window instead of the manager window', () => {
    managers.list = [fakeManager(1, { 10: 'moved-tab' }, () => 2)]
    shell.windowId = 1

    const seen = withOwnerTab(10, (_manager, tabId) => ({ tabId, current: shell.windowId }))

    expect(seen).toEqual({ tabId: 'moved-tab', current: 2 })
  })
})
