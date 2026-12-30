import { test, expect } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import type { ViewState } from '../../src/shared/common/types'
import { cleanupUserData, execInTab, invokeFromPage, launchApp, waitFor, type LaunchedApp } from '../harness/app'
import { startServer, type TestServer } from '../harness/server'

const SHADOW = "document.querySelector('[data-pola-reader]')?.shadowRoot"

async function openTab({ app: launchedApp, page, view }: LaunchedApp, url: string): Promise<string> {
  const created = await invokeFromPage(page, 'tabs.create', { url })
  const tabId = (created as { result: string }).result
  await waitFor(async () => {
    const state = await view()
    return state.activeTabId === tabId && state.tabs[tabId]?.runtime.loaded === true
  })
  await waitFor(async () => (await execInTab(launchedApp, tabId, 'document.readyState')) === 'complete')
  return tabId
}

async function isReading(app: ElectronApplication, tabId: string): Promise<boolean> {
  return (await execInTab(app, tabId, `Boolean(${SHADOW}?.querySelector('.article'))`)) === true
}

async function readInShadow(app: ElectronApplication, tabId: string, expression: string): Promise<unknown> {
  return execInTab(app, tabId, `((root) => ${expression})(${SHADOW})`)
}

async function isOnTop(app: ElectronApplication, tabId: string): Promise<boolean> {
  const code = "Boolean(document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.hasAttribute('data-pola-reader'))"
  return (await execInTab(app, tabId, code)) === true
}

async function toggleReader(launched: LaunchedApp, tabId: string, expected: boolean): Promise<void> {
  await invokeFromPage(launched.page, 'reader.toggle')
  await waitFor(async () => (await isReading(launched.app, tabId)) === expected)
  await waitFor(async () => (await launched.view()).reader?.open === expected)
}

async function sendKey(
  app: ElectronApplication,
  tabId: string,
  keyCode: string,
  modifiers: ('meta' | 'control' | 'alt')[] = []
): Promise<void> {
  await app.evaluate(
    (_electron, payload: { tabId: string; keyCode: string; modifiers: ('meta' | 'control' | 'alt')[] }) => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as {
        getTabManager: () => { getWebContents: (id: string) => Electron.WebContents | null }
      }
      const contents = hook.getTabManager().getWebContents(payload.tabId)
      contents?.focus()
      contents?.sendInputEvent({ type: 'keyDown', keyCode: payload.keyCode, modifiers: payload.modifiers })
      contents?.sendInputEvent({ type: 'keyUp', keyCode: payload.keyCode, modifiers: payload.modifiers })
    },
    { tabId, keyCode, modifiers }
  )
}

async function matchesFor(launched: LaunchedApp, query: string): Promise<number> {
  await invokeFromPage(launched.page, 'find.open')
  await invokeFromPage(launched.page, 'find.setQuery', { query })
  await new Promise((resolve) => setTimeout(resolve, 400))
  const { matches } = (await launched.view()).find
  await invokeFromPage(launched.page, 'find.close')
  return matches
}

async function withApp(run: (launched: LaunchedApp, server: TestServer) => Promise<void>): Promise<void> {
  const server = await startServer()
  const launched = await launchApp()
  try {
    await run(launched, server)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
}

test('reader: the button shows only on articles', async () => {
  await withApp(async (launched, server) => {
    const { page } = launched
    await openTab(launched, `${server.url}/reader/article`)
    await page.mouse.move(0, 0)
    await expect(page.locator('.url-reader')).toBeHidden()
    await page.locator('.url-bar').hover()
    await expect(page.locator('.url-reader')).toBeVisible()

    await openTab(launched, `${server.url}/page2`)
    await expect(page.locator('.url-reader')).toHaveCount(0)
  })
})

test('reader: opens a clean copy over the page and closes back to the same place', async () => {
  await withApp(async (launched, server) => {
    const { app, page, view } = launched
    const tabId = await openTab(launched, `${server.url}/reader/article`)
    await execInTab(app, tabId, 'window.scrollTo(0, 300)')
    const scrollBefore = await execInTab(app, tabId, 'window.scrollY')
    expect(scrollBefore).toBeGreaterThan(0)
    const historyLength = await execInTab(app, tabId, 'history.length')

    await page.locator('.url-bar').hover()
    await page.locator('.url-reader').click()
    await waitFor(async () => isReading(app, tabId))
    await expect(page.locator('.url-reader')).toHaveAttribute('data-active', 'true')
    await page.mouse.move(0, 0)
    await expect(page.locator('.url-reader')).toBeVisible()

    expect(await readInShadow(app, tabId, "root.querySelector('h1').textContent")).toBe("The keeper's log")
    expect(await readInShadow(app, tabId, "root.querySelector('.meta').textContent")).toContain('Harbour Weekly')
    expect(await readInShadow(app, tabId, "root.querySelector('.content').textContent")).toContain('quetzalword')
    expect(await readInShadow(app, tabId, "root.querySelector('.content').textContent")).not.toContain('zebrafootnav')
    expect(await readInShadow(app, tabId, "root.querySelectorAll('[onerror], script, a[href^=\"javascript:\"]').length")).toBe(0)
    expect(await isOnTop(app, tabId)).toBe(true)
    expect(await execInTab(app, tabId, 'getComputedStyle(document.documentElement).overflow')).toBe('hidden')
    expect(await execInTab(app, tabId, 'location.pathname')).toBe('/reader/article')
    expect(await execInTab(app, tabId, 'history.length')).toBe(historyLength)

    await readInShadow(app, tabId, "root.querySelector('a[href=\"#note\"]').click()")
    expect(await execInTab(app, tabId, 'location.hash')).toBe('')

    expect(await matchesFor(launched, 'zebrafootnav')).toBe(0)
    expect(await matchesFor(launched, 'quetzalword')).toBe(1)

    await sendKey(app, tabId, 'Escape')
    await waitFor(async () => !(await isReading(app, tabId)))
    expect(await isOnTop(app, tabId)).toBe(false)
    expect(await execInTab(app, tabId, 'getComputedStyle(document.documentElement).overflow')).toBe('visible')
    expect(await execInTab(app, tabId, 'window.scrollY')).toBe(scrollBefore)
  })
})

test('reader: the shortcut toggles it', async () => {
  await withApp(async (launched, server) => {
    const { app } = launched
    const tabId = await openTab(launched, `${server.url}/reader/article`)
    let keyCode = 'R'
    let modifiers: ('meta' | 'alt')[] = ['meta', 'alt']
    if (process.platform !== 'darwin') {
      keyCode = 'F9'
      modifiers = []
    }
    await sendKey(app, tabId, keyCode, modifiers)
    await waitFor(async () => isReading(app, tabId))
    await sendKey(app, tabId, keyCode, modifiers)
    await waitFor(async () => !(await isReading(app, tabId)))
  })
})

test('reader: works under a strict content security policy with trusted types', async () => {
  await withApp(async (launched, server) => {
    const { app, page, view } = launched
    const tabId = await openTab(launched, `${server.url}/reader/strict`)
    await toggleReader(launched, tabId, true)
    expect(await readInShadow(app, tabId, "root.querySelector('.content').textContent")).toContain('quetzalword')
    expect(await readInShadow(app, tabId, "getComputedStyle(root.querySelector('.reader')).position")).toBe('fixed')
  })
})

test('reader: stays usable over a page with a modal dialog and leaves it open', async () => {
  await withApp(async (launched, server) => {
    const { app } = launched
    const tabId = await openTab(launched, `${server.url}/reader/modal`)
    await toggleReader(launched, tabId, true)
    expect(await isOnTop(app, tabId)).toBe(true)

    await sendKey(app, tabId, 'Escape')
    await waitFor(async () => !(await isReading(app, tabId)))
    expect(await execInTab(app, tabId, "document.getElementById('wall').open")).toBe(true)
  })
})

test('reader: goes back on top of dialogs and popovers opened after it', async () => {
  await withApp(async (launched, server) => {
    const { app } = launched
    const tabId = await openTab(launched, `${server.url}/reader/article`)
    await toggleReader(launched, tabId, true)
    await readInShadow(app, tabId, "root.querySelector('.reader').scrollTop = 500")

    await execInTab(
      app,
      tabId,
      `const wall = document.createElement('dialog'); wall.textContent = 'Subscribe'; document.body.append(wall); wall.showModal()`
    )
    await waitFor(async () => isOnTop(app, tabId))
    expect(await readInShadow(app, tabId, "root.querySelector('.reader').scrollTop")).toBe(500)

    await execInTab(
      app,
      tabId,
      `const tip = document.createElement('div'); tip.popover = 'manual'; tip.textContent = 'Tip'; tip.style.cssText = 'width:100%;height:100%'; document.body.append(tip); tip.showPopover()`
    )
    await waitFor(async () => isOnTop(app, tabId))
    expect(await readInShadow(app, tabId, "root.querySelector('.reader').scrollTop")).toBe(500)
  })
})

test('reader: stays off the home page of a site', async () => {
  await withApp(async (launched, server) => {
    await openTab(launched, `${server.url}/`)
    await new Promise((resolve) => setTimeout(resolve, 500))
    await expect(launched.page.locator('.url-reader')).toHaveCount(0)
  })
})

test('reader: in a link preview Esc closes the reading view first', async () => {
  await withApp(async (launched, server) => {
    const { app, view } = launched
    const tabId = await openTab(launched, `${server.url}/page1`)
    await app.evaluate(
      (_electron, payload: { tabId: string; url: string }) => {
        const hook = (globalThis as Record<string, unknown>).__polaE2E as {
          getTabManager: () => { openPreview: (parentTabId: string, url: string) => void }
        }
        hook.getTabManager().openPreview(payload.tabId, payload.url)
      },
      { tabId, url: `${server.url}/reader/article` }
    )
    await waitFor(async () => Boolean((await view()).linkPreview.previewTabId && (await view()).reader?.available))
    const previewId = (await view()).linkPreview.previewTabId as string
    await toggleReader(launched, previewId, true)

    await sendKey(app, previewId, 'Escape')
    await waitFor(async () => !(await isReading(app, previewId)))
    expect((await view()).linkPreview.previewTabId).toBe(previewId)

    await sendKey(app, previewId, 'Escape')
    await waitFor(async () => (await view()).linkPreview.previewTabId === null)
  })
})

test('reader: each window has its own reading view', async () => {
  await withApp(async (launched, server) => {
    const { app, page, view } = launched
    const tabId = await openTab(launched, `${server.url}/reader/article`)
    await invokeFromPage(page, 'window.new')
    const openStates = async (): Promise<boolean[]> =>
      app.evaluate(() => {
        const hook = (globalThis as Record<string, unknown>).__polaE2E as {
          getWindows: () => Electron.BrowserWindow[]
          getViewForWindow: (windowId: number) => ViewState
        }
        return hook.getWindows().map((window) => Boolean(hook.getViewForWindow(window.id).reader?.open))
      })
    await waitFor(async () => (await openStates()).length === 2)

    await toggleReader(launched, tabId, true)
    expect((await openStates()).filter(Boolean)).toHaveLength(1)
    expect((await view()).reader?.open).toBe(true)
  })
})

test('reader: a page without an article shows a notice', async () => {
  await withApp(async (launched, server) => {
    const { app, page, view } = launched
    const tabId = await openTab(launched, `${server.url}/reader/empty`)
    await invokeFromPage(page, 'reader.toggle')
    await waitFor(async () => (await execInTab(app, tabId, `Boolean(${SHADOW}?.querySelector('.toast'))`)) === true)
    await waitFor(async () => (await execInTab(app, tabId, "!document.querySelector('[data-pola-reader]')")) === true, 8000)
    expect((await view()).reader?.open).toBe(false)
  })
})

test('reader: in-page navigation closes it, rewriting the same address does not', async () => {
  await withApp(async (launched, server) => {
    const { app, page, view } = launched
    const tabId = await openTab(launched, `${server.url}/reader/spa`)
    await toggleReader(launched, tabId, true)
    await execInTab(app, tabId, 'window.rewriteSameAddress()')
    await new Promise((resolve) => setTimeout(resolve, 500))
    expect(await isReading(app, tabId)).toBe(true)
    await execInTab(app, tabId, 'window.goElsewhere()')
    await waitFor(async () => !(await isReading(app, tabId)))
    await waitFor(async () => (await view()).reader?.open === false)
  })
})

test('reader: works in a private tab', async () => {
  await withApp(async (launched, server) => {
    const { page, view } = launched
    await invokeFromPage(page, 'navigation.openInSpace', { url: `${server.url}/reader/article`, profileId: 'private' })
    await waitFor(async () => {
      const state = await view()
      const id = state.activeTabId
      return Boolean(id && state.tabs[id].record.profileId === 'private' && state.reader?.available)
    })
    await toggleReader(launched, (await view()).activeTabId as string, true)
  })
})

test('reader: preferences survive a restart', async () => {
  const server = await startServer()
  let launched = await launchApp()
  const { userDataDir } = launched
  try {
    let tabId = await openTab(launched, `${server.url}/reader/article`)
    await toggleReader(launched, tabId, true)
    await readInShadow(launched.app, tabId, "root.querySelector('.button[data-theme=sepia]').click()")
    await readInShadow(launched.app, tabId, "root.querySelector('.button[data-font=sans]').click()")
    await new Promise((resolve) => setTimeout(resolve, 800))
    await launched.app.close()

    launched = await launchApp({ userDataDir })
    tabId = await openTab(launched, `${server.url}/reader/article`)
    await toggleReader(launched, tabId, true)
    expect(await readInShadow(launched.app, tabId, "root.querySelector('.reader').dataset.theme")).toBe('sepia')
    expect(await readInShadow(launched.app, tabId, "root.querySelector('.reader').dataset.font")).toBe('sans')
  } finally {
    await launched.app.close()
    await cleanupUserData(userDataDir)
    await server.close()
  }
})

test('reader: in a narrow sidebar the button is hidden at rest, appears on hover and hides copy', async () => {
  await withApp(async (launched, server) => {
    const { page, view } = launched
    await invokeFromPage(page, 'shell.setSidebarWidth', { width: 200 })
    await waitFor(async () => (await view()).settings.sidebarWidth === 200)
    await openTab(launched, `${server.url}/reader/article`)
    await waitFor(async () => (await view()).reader?.available === true)
    const readerButton = page.locator('.url-reader')
    await page.mouse.move(0, 0)
    await expect(readerButton).toBeHidden()
    await page.locator('.url-bar').hover()
    await expect(readerButton).toBeVisible()
    await expect(page.locator('.url-copy')).toBeHidden()
    const domainFits = await page.locator('.url-address-domain').evaluate((node) => node.scrollWidth <= node.clientWidth + 1)
    expect(domainFits).toBe(true)
    await readerButton.click()
    await waitFor(async () => (await view()).reader?.open === true)
    await page.mouse.move(0, 0)
    await expect(readerButton).toBeVisible()
    await expect(readerButton).toHaveAttribute('data-active', 'true')
  })
})
