import { test, expect } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import { cleanupUserData, invokeFromPage, launchApp, waitFor } from '../harness/app'
import { startServer } from '../harness/server'
import type { ViewState } from '../../src/shared/common/types'

interface WindowSnapshot {
  id: number
  title: string
  view: ViewState
}

async function windows(app: ElectronApplication): Promise<WindowSnapshot[]> {
  return (await app.evaluate(() => {
    const hook = (globalThis as Record<string, unknown>).__polaE2E as {
      getWindows: () => Electron.BrowserWindow[]
      getViewForWindow: (windowId: number) => ViewState
    }
    return hook.getWindows().map((window) => ({
      id: window.id,
      title: window.getTitle(),
      view: hook.getViewForWindow(window.id)
    }))
  })) as WindowSnapshot[]
}

async function sidebarPages(app: ElectronApplication): Promise<Page[]> {
  return app
    .windows()
    .filter((candidate) => candidate.url().includes('/sidebar/index.html'))
}

async function openSecondWindow(app: ElectronApplication, firstPage: Page): Promise<Page> {
  const before = new Set(await sidebarPages(app))
  await invokeFromPage(firstPage, 'window.new')
  await waitFor(async () => (await windows(app)).length === 2)
  await waitFor(async () => (await sidebarPages(app)).length === 2)
  const created = (await sidebarPages(app)).find((candidate) => !before.has(candidate))
  if (!created) {
    throw new Error('second sidebar page not found')
  }
  await created.waitForLoadState('domcontentloaded')
  return created
}

test('windows: open a second window with shared tabs and independent active tab', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { app, page } = launched
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const snapshots = await windows(app)
      const state = snapshots[0]?.view
      if (!state) {
        return false
      }
      const id = Object.keys(state.tabs)[0]
      return Boolean(id && state.tabs[id].runtime.loaded && state.activeTabId === id)
    })
    const before = await windows(app)
    const tabId = Object.keys(before[0].view.tabs)[0]
    const firstId = before[0].id
    await waitFor(async () => (await windows(app)).find((item) => item.id === firstId)?.title === 'Page one')

    const secondPage = await openSecondWindow(app, page)
    const opened = await windows(app)
    expect(opened).toHaveLength(2)
    const first = opened.find((item) => item.id === firstId)!
    const second = opened.find((item) => item.id !== firstId)!
    expect(second.view.activeTabId).toBeNull()
    expect(second.view.tabs[tabId].inOtherWindow).toBe(true)
    expect(first.view.tabs[tabId].inOtherWindow).toBe(false)
    expect(second.view.spaces).toEqual(first.view.spaces)
    expect(second.view.placements).toEqual(first.view.placements)
    expect(second.view.settings).toEqual(first.view.settings)
    expect(second.view.newTab.open).toBe(true)
    expect(first.view.newTab.open).toBe(false)
    expect(second.view.activeSpaceId).toBe(first.view.activeSpaceId)
    expect(second.title).toBe('Pola')

    await invokeFromPage(secondPage, 'tabs.showInWindow', { tabId })
    await waitFor(async () => {
      const state = (await windows(app)).find((item) => item.id === second.id)!
      return state.view.activeTabId === tabId
    })
    const moved = await windows(app)
    const firstAfter = moved.find((item) => item.id === firstId)!
    const secondAfter = moved.find((item) => item.id === second.id)!
    expect(firstAfter.view.activeTabId).toBeNull()
    expect(firstAfter.view.tabs[tabId].inOtherWindow).toBe(true)
    expect(secondAfter.view.tabs[tabId].inOtherWindow).toBe(false)
    expect(secondAfter.view.tabs[tabId].runtime.loaded).toBe(true)
    expect(secondAfter.view.newTab.open).toBe(false)
    await waitFor(async () => {
      const state = (await windows(app)).find((item) => item.id === second.id)!
      return state.title === 'Page one'
    })

    // Clicking a tab that is open in another window focuses that window instead of moving it.
    await invokeFromPage(page, 'tabs.activate', { tabId })
    const afterClick = await windows(app)
    expect(afterClick.find((item) => item.id === second.id)!.view.activeTabId).toBe(tabId)
    expect(afterClick.find((item) => item.id === firstId)!.view.activeTabId).toBeNull()
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('windows: closing a window keeps tabs and audio alive in the remaining window', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { app, page } = launched
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const state = (await windows(app))[0]?.view
      const id = state ? Object.keys(state.tabs)[0] : undefined
      return Boolean(state && id && state.tabs[id].runtime.loaded && state.activeTabId === id)
    })
    const firstId = (await windows(app))[0].id
    const tabId = Object.keys((await windows(app))[0].view.tabs)[0]
    await openSecondWindow(app, page)
    const opened = await windows(app)
    const secondId = opened.find((item) => item.id !== firstId)!.id
    await app.evaluate((_electron, windowId: number) => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as { getWindows: () => Electron.BrowserWindow[] }
      hook.getWindows().find((window) => window.id === windowId)?.close()
    }, secondId)
    await waitFor(async () => (await windows(app)).length === 1)
    const remaining = await windows(app)
    expect(remaining[0].view.tabs[tabId].runtime.loaded).toBe(true)
    expect(remaining[0].view.tabs[tabId].inOtherWindow).toBe(false)
    expect(remaining[0].view.activeTabId).toBe(tabId)
    await invokeFromPage(page, 'tabs.activate', { tabId })
    expect((await windows(app))[0].view.activeTabId).toBe(tabId)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})
