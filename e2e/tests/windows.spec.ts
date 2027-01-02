import { test, expect } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import { cleanupUserData, invokeFromPage, launchApp, submitNewTabPanel, waitFor, waitForWindow } from '../harness/app'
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

async function execInTabForWindow(app: ElectronApplication, windowId: number, tabId: string, code: string): Promise<unknown> {
  return app.evaluate(
    async (_electron, payload: { windowId: number; tabId: string; code: string }) => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as {
        getTabManagerForWindow: (windowId: number) => {
          getWebContents: (tabId: string) => Electron.WebContents | null
        } | null
      }
      const wc = hook.getTabManagerForWindow(payload.windowId)?.getWebContents(payload.tabId)
      if (!wc) {
        return null
      }
      return wc.executeJavaScript(payload.code, true)
    },
    { windowId, tabId, code }
  )
}

async function sidebarPageOf(app: ElectronApplication, windowId: number): Promise<Page> {
  for (const candidate of await sidebarPages(app)) {
    const handle = await app.browserWindow(candidate)
    if ((await handle.evaluate((window) => window.id)) === windowId) {
      return candidate
    }
  }
  throw new Error('sidebar page not found')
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

test('windows: new window copies spaces, folders and tabs with independent pages', async () => {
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
    const firstBefore = (await windows(app))[0].view
    const sourceTabId = firstBefore.activeTabId!

    const secondPage = await openSecondWindow(app, page)
    const opened = await windows(app)
    expect(opened).toHaveLength(2)
    const first = opened.find((item) => item.id === firstId)!
    const second = opened.find((item) => item.id !== firstId)!
    expect(second.view.spaces).toEqual(first.view.spaces)
    expect(second.view.folders).toEqual(first.view.folders)
    expect(Object.keys(second.view.tabs)).toHaveLength(Object.keys(first.view.tabs).length)
    expect(second.view.activeSpaceId).toBe(first.view.activeSpaceId)
    expect(second.view.activeTabId).not.toBeNull()
    expect(second.view.activeTabId).not.toBe(sourceTabId)
    const cloned = second.view.tabs[second.view.activeTabId!]
    expect(cloned.runtime.loaded).toBe(true)
    expect(cloned.record.url.endsWith('/page1')).toBe(true)
    for (const [id, tab] of Object.entries(second.view.tabs)) {
      if (id !== second.view.activeTabId) {
        expect(tab.runtime.loaded).toBe(false)
      }
    }

    // Navigating in the second window does not change the first window.
    await execInTabForWindow(app, second.id, second.view.activeTabId!, "document.title = 'Second only'")
    await waitFor(async () => {
      const state = (await windows(app)).find((item) => item.id === second.id)!
      const tab = state.view.tabs[state.view.activeTabId!]
      return tab.record.title === 'Second only'
    })
    const firstAfterNavigate = (await windows(app)).find((item) => item.id === firstId)!
    expect(firstAfterNavigate.view.tabs[sourceTabId].record.title).not.toBe('Second only')
    expect(firstAfterNavigate.view.activeTabId).toBe(sourceTabId)

    // Creating and closing a non-pinned tab in the first window leaves the second untouched.
    const secondBefore = (await windows(app)).find((item) => item.id === second.id)!.view
    const secondSnapshot = {
      ids: Object.keys(secondBefore.tabs).sort(),
      activeTabId: secondBefore.activeTabId,
      activeUrl: secondBefore.tabs[secondBefore.activeTabId!].record.url,
      activeTitle: secondBefore.tabs[secondBefore.activeTabId!].record.title
    }
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page2` })
    await waitFor(async () => {
      const state = (await windows(app)).find((item) => item.id === firstId)!
      return Object.keys(state.view.tabs).length === 2
    })
    const afterCreate = await windows(app)
    expect(Object.keys(afterCreate.find((item) => item.id === second.id)!.view.tabs)).toHaveLength(
      Object.keys(second.view.tabs).length
    )
    const secondAfter = afterCreate.find((item) => item.id === second.id)!.view
    expect(Object.keys(secondAfter.tabs).sort()).toEqual(secondSnapshot.ids)
    expect(secondAfter.activeTabId).toBe(secondSnapshot.activeTabId)
    expect(secondAfter.tabs[secondAfter.activeTabId!].record.url).toBe(secondSnapshot.activeUrl)
    expect(secondAfter.tabs[secondAfter.activeTabId!].record.title).toBe(secondSnapshot.activeTitle)
    expect(secondAfter.tabs[secondAfter.activeTabId!].runtime.loaded).toBe(true)
    await app.evaluate((_electron, windowId: number) => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as { getWindows: () => Electron.BrowserWindow[] }
      hook.getWindows().find((window) => window.id === windowId)?.close()
    }, firstId)
    await waitFor(async () => (await windows(app)).length === 1)
    expect((await windows(app))[0].id).toBe(second.id)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('windows: shared window tabs keep open tabs in step across windows', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { app, page } = launched
    await invokeFromPage(page, 'shell.updateSettings', { patch: { sharedWindowTabs: true } })
    await waitFor(async () => (await windows(app))[0]?.view.settings.sharedWindowTabs === true)
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const state = (await windows(app))[0]?.view
      const id = state ? Object.keys(state.tabs)[0] : undefined
      return Boolean(state && id && state.tabs[id].runtime.loaded && state.activeTabId === id)
    })
    const firstId = (await windows(app))[0].id
    const firstTabId = (await windows(app))[0].view.activeTabId!

    const secondPage = await openSecondWindow(app, page)
    await waitFor(async () => (await windows(app)).length === 2)
    const opened = await windows(app)
    const secondId = opened.find((item) => item.id !== firstId)!.id
    const secondBefore = opened.find((item) => item.id === secondId)!
    const firstBefore = opened.find((item) => item.id === firstId)!
    expect(Object.keys(secondBefore.view.tabs).sort()).toEqual(Object.keys(firstBefore.view.tabs).sort())
    expect(secondBefore.view.activeSpaceId).toBe(firstBefore.view.activeSpaceId)
    expect(secondBefore.view.activeTabId).toBeNull()

    await invokeFromPage(secondPage, 'tabs.create', { url: `${server.url}/page2` })
    await waitFor(async () => {
      const state = (await windows(app)).find((item) => item.id === secondId)?.view
      if (!state) {
        return false
      }
      return Object.keys(state.tabs).length === 2 && state.activeTabId !== null
    })
    const secondTabId = (await windows(app)).find((item) => item.id === secondId)!.view.activeTabId!
    const firstAfterCreate = (await windows(app)).find((item) => item.id === firstId)!.view
    const secondAfterCreate = (await windows(app)).find((item) => item.id === secondId)!.view
    expect(Object.keys(firstAfterCreate.tabs).sort()).toEqual(Object.keys(secondAfterCreate.tabs).sort())
    expect(firstAfterCreate.activeTabId).toBe(firstTabId)
    expect(secondAfterCreate.activeTabId).toBe(secondTabId)
    expect(firstAfterCreate.tabs[secondTabId]?.record.url.endsWith('/page2')).toBe(true)

    await invokeFromPage(page, 'tabs.close', { tabId: secondTabId })
    await waitFor(async () => {
      const firstState = (await windows(app)).find((item) => item.id === firstId)?.view
      const secondState = (await windows(app)).find((item) => item.id === secondId)?.view
      return Boolean(firstState && secondState && Object.keys(firstState.tabs).length === 1 && Object.keys(secondState.tabs).length === 1)
    })
    const afterClose = await windows(app)
    expect(afterClose.find((item) => item.id === firstId)!.view.activeTabId).toBe(firstTabId)
    expect(afterClose.find((item) => item.id === secondId)!.view.activeTabId).toBeNull()
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('windows: shared window tabs survive closing the primary window and leaving the mode', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { app, page } = launched
    await invokeFromPage(page, 'shell.updateSettings', { patch: { sharedWindowTabs: true } })
    await waitFor(async () => (await windows(app))[0]?.view.settings.sharedWindowTabs === true)
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const state = (await windows(app))[0]?.view
      const id = state ? Object.keys(state.tabs)[0] : undefined
      return Boolean(state && id && state.tabs[id].runtime.loaded && state.activeTabId === id)
    })
    const firstId = (await windows(app))[0].id
    const secondPage = await openSecondWindow(app, page)
    await waitFor(async () => (await windows(app)).length === 2)
    const secondId = (await windows(app)).find((item) => item.id !== firstId)!.id
    await invokeFromPage(secondPage, 'tabs.create', { url: `${server.url}/page2` })
    await waitFor(async () => {
      const state = (await windows(app)).find((item) => item.id === secondId)?.view
      return Boolean(state && state.activeTabId && state.tabs[state.activeTabId]?.runtime.loaded)
    })
    const secondTabId = (await windows(app)).find((item) => item.id === secondId)!.view.activeTabId!

    await app.evaluate((_electron, windowId: number) => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as { getWindows: () => Electron.BrowserWindow[] }
      hook.getWindows().find((window) => window.id === windowId)?.close()
    }, firstId)
    await waitFor(async () => (await windows(app)).length === 1)
    const remaining = (await windows(app))[0]
    expect(remaining.id).toBe(secondId)
    expect(remaining.view.activeTabId).toBe(secondTabId)
    expect(remaining.view.tabs[secondTabId].record.url.endsWith('/page2')).toBe(true)
    expect(Object.keys(remaining.view.tabs)).toHaveLength(2)

    const thirdPage = await openSecondWindow(app, secondPage)
    await waitFor(async () => (await windows(app)).length === 2)
    const thirdId = (await windows(app)).find((item) => item.id !== secondId)!.id
    await invokeFromPage(thirdPage, 'tabs.create', { url: `${server.url}/page3` })
    await waitFor(async () => {
      const state = (await windows(app)).find((item) => item.id === thirdId)?.view
      return Boolean(state && state.activeTabId && Object.keys(state.tabs).length === 3)
    })
    const thirdTabId = (await windows(app)).find((item) => item.id === thirdId)!.view.activeTabId!
    const sharedSecond = (await windows(app)).find((item) => item.id === secondId)!.view
    expect(Object.keys(sharedSecond.tabs)).toHaveLength(3)
    expect(sharedSecond.tabs[thirdTabId].record.url.endsWith('/page3')).toBe(true)

    await invokeFromPage(thirdPage, 'shell.updateSettings', { patch: { sharedWindowTabs: false } })
    await waitFor(async () => {
      const states = await windows(app)
      return states.length === 2 && states.every((item) => item.view.settings.sharedWindowTabs === false)
    })
    const independent = await windows(app)
    const firstWindowView = independent.find((item) => item.id === secondId)!.view
    const secondWindowView = independent.find((item) => item.id === thirdId)!.view
    expect(Object.keys(firstWindowView.tabs)).toHaveLength(3)
    expect(Object.keys(secondWindowView.tabs)).toHaveLength(3)
    expect(firstWindowView.activeTabId).not.toBeNull()
    expect(secondWindowView.activeTabId).not.toBeNull()
    expect(firstWindowView.tabs[firstWindowView.activeTabId!].record.url.endsWith('/page2')).toBe(true)
    expect(secondWindowView.tabs[secondWindowView.activeTabId!].record.url.endsWith('/page3')).toBe(true)

    await invokeFromPage(thirdPage, 'tabs.create', { url: `${server.url}/page4` })
    await waitFor(async () => {
      const state = (await windows(app)).find((item) => item.id === thirdId)?.view
      return Boolean(state && Object.keys(state.tabs).length === 4)
    })
    const firstAfterIndependent = (await windows(app)).find((item) => item.id === secondId)!.view
    expect(Object.keys(firstAfterIndependent.tabs)).toHaveLength(3)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('windows: closing a secondary window leaves other tabs intact', async () => {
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
    const sourceTabId = (await windows(app))[0].view.activeTabId!
    await openSecondWindow(app, page)
    const opened = await windows(app)
    const secondId = opened.find((item) => item.id !== firstId)!.id
    await app.evaluate((_electron, windowId: number) => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as { getWindows: () => Electron.BrowserWindow[] }
      const win = hook.getWindows().find((window) => window.id === windowId)
      win?.close()
    }, secondId)
    await waitFor(async () => (await windows(app)).length === 1)
    const remaining = await windows(app)
    expect(remaining[0].id).toBe(firstId)
    expect(remaining[0].view.tabs[sourceTabId].runtime.loaded).toBe(true)
    expect(remaining[0].view.activeTabId).toBe(sourceTabId)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('windows: an open Settings window never breaks the view broadcast', async () => {
  const launched = await launchApp()
  try {
    const { app, page } = launched
    await app.evaluate(() => {
      const errors: string[] = []
      ;(globalThis as Record<string, unknown>).__uncaught = errors
      process.on('uncaughtException', (error) => errors.push(error.message))
    })
    const uncaught = () => app.evaluate(() => (globalThis as Record<string, unknown>).__uncaught as string[])

    await invokeFromPage(page, 'shell.openSettings')
    const settings = await waitForWindow(app, '/settings/index.html')
    await settings.waitForLoadState('domcontentloaded')

    await invokeFromPage(settings, 'shell.updateSettings', { patch: { suggestionsEnabled: false } })
    await settings.waitForTimeout(200)
    expect(await uncaught()).toEqual([])

    const firstId = (await windows(app))[0].id
    await openSecondWindow(app, page)
    const secondId = (await windows(app)).find((item) => item.id !== firstId)!.id
    await app.evaluate((_electron, windowId: number) => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as { getWindows: () => Electron.BrowserWindow[] }
      hook.getWindows().find((window) => window.id === windowId)?.close()
    }, secondId)
    await waitFor(async () => (await windows(app)).length === 1)
    await settings.waitForTimeout(200)
    expect(await uncaught()).toEqual([])
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
  }
})

// Presses the "New tab" shortcut on the sidebar of one window, whichever window the system has focused.
async function pressNewTabIn(app: ElectronApplication, windowId: number): Promise<void> {
  await app.evaluate((electronModule, id: number) => {
    const contents = electronModule.BrowserWindow.fromId(id)?.webContents
    if (!contents) {
      throw new Error('window not found')
    }
    contents.sendInputEvent({ type: 'keyDown', keyCode: 'T', modifiers: ['meta'] })
    contents.sendInputEvent({ type: 'keyUp', keyCode: 'T', modifiers: ['meta'] })
  }, windowId)
}

// The window that really shows the panel: the view is attached, visible, and its page renders the open state.
async function newTabPanelWindow(app: ElectronApplication): Promise<number | null> {
  return app.evaluate(async (electronModule) => {
    for (const window of electronModule.BrowserWindow.getAllWindows()) {
      const panel = (window.contentView.children as Electron.WebContentsView[]).find((child) =>
        child.webContents?.getURL().includes('/newtab/index.html')
      )
      if (!panel || !panel.getVisible()) {
        continue
      }
      const rendered = await panel.webContents.executeJavaScript("Boolean(document.querySelector('.new-tab-panel.is-open'))")
      return rendered ? window.id : null
    }
    return null
  })
}

async function launchWithTwoWindows(url: string) {
  const launched = await launchApp()
  const { app, page } = launched
  await invokeFromPage(page, 'tabs.create', { url })
  await waitFor(async () => {
    const state = (await windows(app))[0]?.view
    return Boolean(state?.activeTabId && state.tabs[state.activeTabId].runtime.loaded)
  })
  const firstId = (await windows(app))[0].id
  // The panel is created in the first window, shortly after launch.
  await waitForWindow(app, '/newtab/index.html')
  await openSecondWindow(app, page)
  const secondId = (await windows(app)).find((item) => item.id !== firstId)!.id
  return { launched, app, firstId, secondId }
}

const tabCount = async (app: ElectronApplication, windowId: number): Promise<number> =>
  Object.keys((await windows(app)).find((item) => item.id === windowId)!.view.tabs).length

test('windows: the new tab shortcut opens a working panel in the window where it is pressed', async () => {
  const server = await startServer()
  const { launched, app, firstId, secondId } = await launchWithTwoWindows(`${server.url}/page1`)
  try {
    await pressNewTabIn(app, secondId)
    await waitFor(async () => (await newTabPanelWindow(app)) === secondId)

    const firstTabs = await tabCount(app, firstId)
    const secondTabs = await tabCount(app, secondId)
    await submitNewTabPanel(app, `${server.url}/page2`)
    await waitFor(async () => (await tabCount(app, secondId)) === secondTabs + 1)
    expect(await tabCount(app, firstId)).toBe(firstTabs)
    await waitFor(async () => (await newTabPanelWindow(app)) === null)

    // With the panel open in one window, the shortcut in the other one moves it there at the first press.
    await pressNewTabIn(app, firstId)
    await waitFor(async () => (await newTabPanelWindow(app)) === firstId)
    await pressNewTabIn(app, secondId)
    await waitFor(async () => (await newTabPanelWindow(app)) === secondId)
    await pressNewTabIn(app, secondId)
    await waitFor(async () => (await newTabPanelWindow(app)) === null)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('windows: a layout or tab change in another window leaves the new tab panel open', async () => {
  const server = await startServer()
  const { launched, app, firstId, secondId } = await launchWithTwoWindows(`${server.url}/page1`)
  try {
    await pressNewTabIn(app, firstId)
    await waitFor(async () => (await newTabPanelWindow(app)) === firstId)

    // A resize recomputes the layout of every window.
    await app.evaluate((electronModule, id: number) => {
      const window = electronModule.BrowserWindow.fromId(id)
      const [width, height] = window?.getSize() ?? [900, 700]
      window?.setSize(width - 60, height - 40)
    }, secondId)
    await launched.page.waitForTimeout(400)
    expect(await newTabPanelWindow(app)).toBe(firstId)

    const secondTabs = await tabCount(app, secondId)
    const secondPage = await sidebarPageOf(app, secondId)
    await invokeFromPage(secondPage, 'tabs.create', { url: `${server.url}/page2` })
    await waitFor(async () => (await tabCount(app, secondId)) === secondTabs + 1)
    await launched.page.waitForTimeout(400)
    expect(await newTabPanelWindow(app)).toBe(firstId)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('windows: the new tab shortcut still works after the window that created the panel is closed', async () => {
  const server = await startServer()
  const { launched, app, firstId, secondId } = await launchWithTwoWindows(`${server.url}/page1`)
  try {
    await app.evaluate((electronModule, id: number) => electronModule.BrowserWindow.fromId(id)?.close(), firstId)
    await waitFor(async () => (await windows(app)).length === 1)
    await pressNewTabIn(app, secondId)
    await waitFor(async () => (await newTabPanelWindow(app)) === secondId)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('windows: settings edits the spaces of the last used window', async () => {
  const launched = await launchApp()
  try {
    const { app, page } = launched
    const firstId = (await windows(app))[0].id
    const secondPage = await openSecondWindow(app, page)
    const opened = await windows(app)
    const second = opened.find((item) => item.id !== firstId)!

    await invokeFromPage(secondPage, 'spaces.create', { name: 'Second only', activate: false })
    await waitFor(async () => {
      const state = (await windows(app)).find((item) => item.id === second.id)!.view
      return state.spaces.some((space) => space.name === 'Second only')
    })
    const firstBefore = (await windows(app)).find((item) => item.id === firstId)!.view
    expect(firstBefore.spaces.some((space) => space.name === 'Second only')).toBe(false)

    await invokeFromPage(secondPage, 'shell.openSettings', { section: 'spaces' })
    const settings = await waitForWindow(app, '/settings/index.html')
    await expect(settings.getByRole('heading', { name: 'Spaces' })).toBeVisible()
    await expect(settings.getByText('You are editing the spaces of the last used window.')).toBeVisible()
    await expect(settings.getByText('Second only')).toBeVisible()

    const row = settings.locator('.ui-form-row').nth(1)
    await row.getByRole('button', { name: 'Rename' }).click()
    const input = row.locator('input.ui-text-field')
    await input.fill('Renamed second')
    await input.press('Enter')
    await waitFor(async () => {
      const state = (await windows(app)).find((item) => item.id === second.id)!.view
      return state.spaces.some((space) => space.name === 'Renamed second')
    })
    const firstAfter = (await windows(app)).find((item) => item.id === firstId)!.view
    expect(firstAfter.spaces.some((space) => space.name === 'Second only')).toBe(false)
    expect(firstAfter.spaces.some((space) => space.name === 'Renamed second')).toBe(false)
    expect(firstAfter.spaces).toHaveLength(firstBefore.spaces.length)

    await app.evaluate((_electron, windowId: number) => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as { getWindows: () => Electron.BrowserWindow[] }
      hook.getWindows().find((window) => window.id === windowId)?.close()
    }, second.id)
    await waitFor(async () => (await windows(app)).length === 1)
    await expect(settings.getByText('Renamed second')).toHaveCount(0)
    await expect(settings.getByText('You are editing the spaces of the last used window.')).toHaveCount(0)
    await expect(settings.locator('.ui-form-row').nth(0)).toContainText('Personal')
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
  }
})
