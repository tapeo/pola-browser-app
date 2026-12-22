import { test, expect } from '@playwright/test'
import { cleanupUserData, execInTab, invokeFromPage, launchApp, pressKey, waitFor } from '../harness/app'
import { startServer } from '../harness/server'

async function createLoadedTab(
  page: import('@playwright/test').Page,
  view: () => Promise<import('../../src/shared/common/types').ViewState>,
  url: string
): Promise<string> {
  const created = await invokeFromPage(page, 'tabs.create', { url })
  const tabId = (created as { ok: boolean; result: string }).result
  await waitFor(async () => {
    const state = await view()
    return state.activeTabId === tabId && state.tabs[tabId]?.runtime.loaded === true
  })
  return tabId
}

async function clickCrossLink(app: import('@playwright/test').ElectronApplication, tabId: string, href: string, shift = false): Promise<void> {
  await execInTab(
    app,
    tabId,
    `(() => {
      let link = document.getElementById('cross-link')
      if (!link) {
        link = document.createElement('a')
        link.id = 'cross-link'
        link.textContent = 'cross'
        document.body.appendChild(link)
      }
      link.href = ${JSON.stringify(href)}
      const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, shiftKey: ${shift ? 'true' : 'false'} })
      link.dispatchEvent(event)
      return true
    })()`,
    true
  )
}

test('link preview: a link from a pinned tab opens a preview and ⌘W closes it, ⇧⌘T reopens it as a tab', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    const tabId = await createLoadedTab(page, view, `${server.url}/page2`)
    await invokeFromPage(page, 'tabs.pinToggle', { tabId })
    await waitFor(async () => (await view()).placements[tabId]?.kind === 'pinned')

    const port = new URL(server.url).port
    await clickCrossLink(app, tabId, `http://localhost:${port}/page1`)
    await waitFor(async () => {
      const state = await view()
      const previewId = state.linkPreview?.previewTabId
      return Boolean(previewId && state.tabs[previewId]?.record.previewOf === tabId)
    })
    let state = await view()
    const previewId = state.linkPreview.previewTabId as string
    expect(state.tabs[previewId].runtime.loaded).toBe(true)
    expect(state.tabs[previewId].record.url.endsWith('/page1')).toBe(true)
    expect(state.activeTabId).toBe(tabId)
    expect(state.tabs[tabId].record.url.endsWith('/page2')).toBe(true)

    await waitFor(async () => {
      return app.evaluate(({ BrowserWindow }) => {
        const win = BrowserWindow.getAllWindows()[0]
        const children = win.contentView.children as Electron.WebContentsView[]
        const found = children.find((child) => child.webContents && child.webContents.getURL().includes('/linkpreview/index.html'))
        return found ? found.getVisible() : false
      })
    })

    await pressKey(app, { keyCode: 'W', modifiers: ['meta'] })
    await waitFor(async () => {
      const current = await view()
      return current.linkPreview.previewTabId === null && !current.tabs[previewId]
    })
    state = await view()
    expect(state.activeTabId).toBe(tabId)
    expect(state.tabs[tabId].record.url.endsWith('/page2')).toBe(true)

    await pressKey(app, { keyCode: 'T', modifiers: ['shift', 'meta'] })
    await waitFor(async () => {
      const current = await view()
      const active = current.activeTabId
      return Boolean(active && active !== tabId && current.tabs[active]?.record.url.includes(`localhost:${port}/page1`))
    })
    state = await view()
    const reopenedId = state.activeTabId as string
    expect(state.tabs[reopenedId].record.previewOf).toBeUndefined()
    expect(state.placements[reopenedId]?.kind).toBe('regular')
    expect(Object.keys(state.tabs).length).toBe(2)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('link preview: shift+click from any tab opens a preview; ⌘O opens it as a tab', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    const tabId = await createLoadedTab(page, view, `${server.url}/page2`)
    const port = new URL(server.url).port
    await clickCrossLink(app, tabId, `http://localhost:${port}/page1`, true)
    await waitFor(async () => {
      const state = await view()
      const previewId = state.linkPreview?.previewTabId
      return Boolean(previewId && state.tabs[previewId]?.record.previewOf === tabId)
    })
    const previewId = (await view()).linkPreview.previewTabId as string

    await pressKey(app, { keyCode: 'O', modifiers: ['meta'] })
    await waitFor(async () => {
      const state = await view()
      return state.activeTabId === previewId && state.linkPreview.previewTabId === null && state.placements[previewId]?.kind === 'regular'
    })
    const state = await view()
    expect(state.tabs[previewId].record.previewOf).toBeUndefined()
    expect(state.tabs[previewId].record.url.includes(`localhost:${port}/page1`)).toBe(true)
    expect(Object.keys(state.tabs).length).toBe(2)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('link preview: survives a tab switch, Esc closes it, the settings switch disables auto preview', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    const pinnedId = await createLoadedTab(page, view, `${server.url}/page2`)
    await invokeFromPage(page, 'tabs.pinToggle', { tabId: pinnedId })
    await waitFor(async () => (await view()).placements[pinnedId]?.kind === 'pinned')
    const otherId = await createLoadedTab(page, view, `${server.url}/another`)
    await invokeFromPage(page, 'tabs.activate', { tabId: pinnedId })
    await waitFor(async () => (await view()).activeTabId === pinnedId)

    const port = new URL(server.url).port
    await clickCrossLink(app, pinnedId, `http://localhost:${port}/page1`)
    await waitFor(async () => {
      const state = await view()
      const previewId = state.linkPreview?.previewTabId
      return Boolean(previewId && state.tabs[previewId]?.record.previewOf === pinnedId)
    })
    const previewId = (await view()).linkPreview.previewTabId as string

    await invokeFromPage(page, 'tabs.activate', { tabId: otherId })
    await waitFor(async () => {
      const state = await view()
      return state.activeTabId === otherId && state.linkPreview.previewTabId === null && state.tabs[previewId]?.record.previewOf === pinnedId
    })
    await invokeFromPage(page, 'tabs.activate', { tabId: pinnedId })
    await waitFor(async () => {
      const state = await view()
      return state.activeTabId === pinnedId && state.linkPreview.previewTabId === previewId
    })

    await new Promise((resolve) => setTimeout(resolve, 200))
    await app.evaluate(
      async (_electron, id: string) => {
        const hook = (globalThis as Record<string, unknown>).__polaE2E as {
          getTabManager: () => { getWebContents: (tabId: string) => Electron.WebContents | null }
        }
        const wc = hook.getTabManager().getWebContents(id)
        if (!wc) {
          return
        }
        wc.focus()
        wc.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' })
        wc.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' })
      },
      previewId
    )
    await waitFor(async () => {
      const state = await view()
      return state.linkPreview.previewTabId === null && !state.tabs[previewId]
    })

    await invokeFromPage(page, 'shell.updateSettings', { patch: { linkPreviewAuto: false } })
    await waitFor(async () => (await view()).settings.linkPreviewAuto === false)
    await clickCrossLink(app, pinnedId, `http://localhost:${port}/page1`)
    await waitFor(async () => {
      const state = await view()
      return state.linkPreview.previewTabId === null && state.tabs[pinnedId].record.url.includes(`localhost:${port}/page1`)
    })
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('link preview: opens in the side panel', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    const pinnedId = await createLoadedTab(page, view, `${server.url}/page2`)
    await invokeFromPage(page, 'tabs.pinToggle', { tabId: pinnedId })
    await waitFor(async () => (await view()).placements[pinnedId]?.kind === 'pinned')
    const port = new URL(server.url).port
    await clickCrossLink(app, pinnedId, `http://localhost:${port}/page1`)
    await waitFor(async () => {
      const state = await view()
      const previewId = state.linkPreview?.previewTabId
      return Boolean(previewId && state.tabs[previewId]?.record.previewOf === pinnedId)
    })
    const previewId = (await view()).linkPreview.previewTabId as string
    const result = await invokeFromPage(page, 'linkPreview.openInPanel')
    expect((result as { ok: boolean }).ok).toBe(true)
    await waitFor(async () => {
      const state = await view()
      return state.panelTabId === previewId && state.placements[previewId]?.kind === 'regular'
    })
    const state = await view()
    expect(state.panel.open).toBe(true)
    expect(state.tabs[previewId].record.previewOf).toBeUndefined()
    expect(state.activeTabId).toBe(pinnedId)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})
