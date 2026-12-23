import { test, expect } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import type { ViewState } from '../../src/shared/common/types'
import { cleanupUserData, execInTab, invokeFromPage, launchApp, pressKey, waitFor } from '../harness/app'
import { startServer } from '../harness/server'

async function createLoadedTab(
  page: Page,
  view: () => Promise<ViewState>,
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

async function elementCenter(app: ElectronApplication, tabId: string, selector: string): Promise<{ x: number; y: number }> {
  const rect = (await execInTab(
    app,
    tabId,
    `(() => {
      const element = document.querySelector(${JSON.stringify(selector)})
      if (!element) return null
      const rect = element.getBoundingClientRect()
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
    })()`
  )) as { x: number; y: number } | null
  if (!rect) {
    throw new Error(`element not found: ${selector}`)
  }
  return rect
}

async function clickInTab(app: ElectronApplication, tabId: string, selector: string, modifiers = 0): Promise<void> {
  const point = await elementCenter(app, tabId, selector)
  await app.evaluate(
    async (_electron, payload: { tabId: string; x: number; y: number; modifiers: number }) => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as {
        getTabManager: () => { getWebContents: (tabId: string) => Electron.WebContents | null }
      }
      const webContents = hook.getTabManager().getWebContents(payload.tabId)
      if (!webContents) {
        return
      }
      webContents.focus()
      const x = Math.round(payload.x)
      const y = Math.round(payload.y)
      webContents.debugger.attach('1.3')
      try {
        await webContents.debugger.sendCommand('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
        for (const type of ['mousePressed', 'mouseReleased']) {
          await webContents.debugger.sendCommand('Input.dispatchMouseEvent', {
            type,
            x,
            y,
            button: 'left',
            clickCount: 1,
            modifiers: payload.modifiers
          })
        }
      } finally {
        webContents.debugger.detach()
      }
    },
    { tabId, x: point.x, y: point.y, modifiers }
  )
}

async function withModifierKeys(
  app: ElectronApplication,
  tabId: string,
  keys: string[],
  action: () => Promise<void>
): Promise<void> {
  await app.evaluate(
    async (_electron, payload: { tabId: string; keys: string[] }) => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as {
        getTabManager: () => { getWebContents: (tabId: string) => Electron.WebContents | null }
      }
      const webContents = hook.getTabManager().getWebContents(payload.tabId)
      if (!webContents) {
        return
      }
      webContents.focus()
      for (const keyCode of payload.keys) {
        webContents.sendInputEvent({ type: 'keyDown', keyCode: keyCode as Electron.KeyCode })
      }
    },
    { tabId, keys }
  )
  await action()
  await app.evaluate(
    async (_electron, payload: { tabId: string; keys: string[] }) => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as {
        getTabManager: () => { getWebContents: (tabId: string) => Electron.WebContents | null }
      }
      const webContents = hook.getTabManager().getWebContents(payload.tabId)
      if (!webContents) {
        return
      }
      for (const keyCode of payload.keys) {
        webContents.sendInputEvent({ type: 'keyUp', keyCode: keyCode as Electron.KeyCode })
      }
    },
    { tabId, keys }
  )
}

async function childOrder(app: ElectronApplication): Promise<{ urls: string[]; visible: boolean[] }> {
  return app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0]
    const children = win.contentView.children as Electron.WebContentsView[]
    return {
      urls: children.map((child) => {
        try {
          return child.webContents?.getURL() ?? ''
        } catch {
          return ''
        }
      }),
      visible: children.map((child) => {
        try {
          return child.getVisible()
        } catch {
          return false
        }
      })
    }
  })
}

test('link preview: a link that opens a new tab becomes a preview, with opener, ⌘W closes it and ⇧⌘T reopens it as a tab', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    const tabId = await createLoadedTab(page, view, `${server.url}/page1`)
    await execInTab(app, tabId, "document.getElementById('popup').setAttribute('rel', 'opener')")
    await clickInTab(app, tabId, '#popup')
    await waitFor(async () => {
      const state = await view()
      const previewId = state.linkPreview?.previewTabId
      return Boolean(previewId && state.tabs[previewId]?.record.previewOf === tabId)
    })
    let state = await view()
    const previewId = state.linkPreview.previewTabId as string
    await waitFor(async () => (await view()).tabs[previewId].runtime.loaded)
    expect(state.tabs[previewId].record.url.endsWith('/popup')).toBe(true)
    expect(state.activeTabId).toBe(tabId)
    expect(state.tabs[tabId].record.url.endsWith('/page1')).toBe(true)
    expect(await execInTab(app, previewId, 'window.opener !== null')).toBe(true)
    expect(await execInTab(app, previewId, 'document.referrer.includes("/page1")')).toBe(true)
    await invokeFromPage(page, 'tabs.zoomIn')
    await waitFor(async () => {
      const info = await app.evaluate(
        (_electron, ids: { preview: string; parent: string }) => {
          const hook = (globalThis as Record<string, unknown>).__polaE2E as {
            getTabManager: () => {
              getWebContents: (tabId: string) => Electron.WebContents | null
              getActiveTabId: () => string | null
              getActiveWebContents: () => Electron.WebContents | null
            }
          }
          const manager = hook.getTabManager()
          const activeContents = manager.getActiveWebContents()
          return {
            activeTabId: manager.getActiveTabId(),
            activeContentsId: activeContents?.id ?? null,
            previewId: manager.getWebContents(ids.preview)?.id ?? null,
            previewLevel: manager.getWebContents(ids.preview)?.getZoomLevel() ?? null
          }
        },
        { preview: previewId, parent: tabId }
      )
      return (
        info.activeTabId === previewId &&
        info.activeContentsId === info.previewId &&
        info.previewLevel !== null &&
        info.previewLevel > 0
      )
    })
    await invokeFromPage(page, 'tabs.zoomReset')

    await waitFor(async () => {
      const contents = await childOrder(app)
      const base = contents.urls.findIndex((url) => url.includes('/page1'))
      const overlay = contents.urls.findIndex((url) => url.includes('/linkpreview/index.html'))
      const preview = contents.urls.findIndex((url) => url.includes('/popup'))
      return base >= 0 && overlay > base && preview > overlay && contents.visible[overlay] && contents.visible[preview]
    })

    await pressKey(app, { keyCode: 'W', modifiers: ['meta'] })
    await waitFor(async () => {
      const current = await view()
      return current.linkPreview.previewTabId === null && !current.tabs[previewId]
    })
    state = await view()
    expect(state.activeTabId).toBe(tabId)
    expect(state.tabs[tabId].record.url.endsWith('/page1')).toBe(true)

    await pressKey(app, { keyCode: 'T', modifiers: ['shift', 'meta'] })
    await waitFor(async () => {
      const current = await view()
      const active = current.activeTabId
      return Boolean(active && active !== tabId && current.tabs[active]?.record.url.includes('/popup'))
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

test('link preview: shift+click opens a same-tab link in a preview, ⌘O opens it as a tab, shift+⌘+click opens a tab', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    const tabId = await createLoadedTab(page, view, `${server.url}/page2`)
    await clickInTab(app, tabId, '#back', 8)
    await waitFor(async () => {
      const state = await view()
      const previewId = state.linkPreview?.previewTabId
      return Boolean(previewId && state.tabs[previewId]?.record.previewOf === tabId)
    })
    const previewId = (await view()).linkPreview.previewTabId as string
    await waitFor(async () => (await view()).tabs[previewId].runtime.loaded)
    expect((await view()).tabs[previewId].record.url.endsWith('/page1')).toBe(true)
    expect((await view()).tabs[tabId].record.url.endsWith('/page2')).toBe(true)

    await withModifierKeys(app, tabId, ['Meta', 'Shift'], async () => {
      await clickInTab(app, tabId, '#back', 12)
    })
    await waitFor(async () => {
      const state = await view()
      return state.linkPreview.previewTabId === null && Object.keys(state.tabs).length === 3
    })
    const state = await view()
    const added = Object.keys(state.tabs).find((id) => id !== tabId && id !== previewId) as string
    expect(state.tabs[added].record.previewOf).toBeUndefined()
    expect(state.tabs[added].record.url.endsWith('/page1')).toBe(true)

    await invokeFromPage(page, 'tabs.activate', { tabId })
    await waitFor(async () => (await view()).activeTabId === tabId)
    await clickInTab(app, tabId, '#back', 8)
    await waitFor(async () => {
      const current = await view()
      return Boolean(current.linkPreview?.previewTabId)
    })
    const secondPreview = (await view()).linkPreview.previewTabId as string
    await pressKey(app, { keyCode: 'O', modifiers: ['meta'] })
    await waitFor(async () => {
      const current = await view()
      return current.activeTabId === secondPreview && current.linkPreview.previewTabId === null && current.placements[secondPreview]?.kind === 'regular'
    })
    expect((await view()).tabs[secondPreview].record.previewOf).toBeUndefined()
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('link preview: survives a tab switch with the overlay above the page, closes on Esc, and clears HTML full screen', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    const tabId = await createLoadedTab(page, view, `${server.url}/page1`)
    const otherId = await createLoadedTab(page, view, `${server.url}/page2`)
    await invokeFromPage(page, 'tabs.activate', { tabId })
    await waitFor(async () => (await view()).activeTabId === tabId)
    await clickInTab(app, tabId, '#popup')
    await waitFor(async () => {
      const state = await view()
      return Boolean(state.linkPreview?.previewTabId)
    })
    const previewId = (await view()).linkPreview.previewTabId as string

    await invokeFromPage(page, 'tabs.activate', { tabId: otherId })
    await waitFor(async () => {
      const state = await view()
      return state.activeTabId === otherId && state.linkPreview.previewTabId === null && state.tabs[previewId]?.record.previewOf === tabId
    })
    await waitFor(async () => {
      const contents = await childOrder(app)
      const overlay = contents.urls.findIndex((url) => url.includes('/linkpreview/index.html'))
      const preview = contents.urls.findIndex((url) => url.endsWith('/popup'))
      return preview >= 0 && contents.visible[preview] === false && (overlay < 0 || contents.visible[overlay] === false)
    })
    await invokeFromPage(page, 'tabs.activate', { tabId })
    await waitFor(async () => {
      const state = await view()
      return state.activeTabId === tabId && state.linkPreview.previewTabId === previewId
    })
    await waitFor(async () => {
      const contents = await childOrder(app)
      const base = contents.urls.findIndex((url) => url.endsWith('/page1'))
      const overlay = contents.urls.findIndex((url) => url.includes('/linkpreview/index.html'))
      const preview = contents.urls.findIndex((url) => url.endsWith('/popup'))
      return base >= 0 && overlay > base && preview > overlay && contents.visible[overlay] && contents.visible[preview]
    })

    await execInTab(app, previewId, 'document.documentElement.requestFullscreen()', true)
    await waitFor(async () => (await view()).htmlFullScreen === true)
    await invokeFromPage(page, 'linkPreview.close')
    await waitFor(async () => {
      const state = await view()
      return state.htmlFullScreen === false && state.linkPreview.previewTabId === null
    })
    expect((await view()).sidebarShown).toBe(true)

    await clickInTab(app, tabId, '#popup')
    await waitFor(async () => Boolean((await view()).linkPreview.previewTabId))
    const nextPreview = (await view()).linkPreview.previewTabId as string
    await waitFor(async () => (await view()).tabs[nextPreview]?.runtime.loaded === true)
    await new Promise((resolve) => setTimeout(resolve, 200))
    await app.evaluate(
      async (_electron, id: string) => {
        const hook = (globalThis as Record<string, unknown>).__polaE2E as {
          getTabManager: () => { getWebContents: (tabId: string) => Electron.WebContents | null }
        }
        const contents = hook.getTabManager().getWebContents(id)
        if (!contents) {
          return
        }
        contents.focus()
        contents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' })
        contents.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' })
      },
      nextPreview
    )
    await waitFor(async () => {
      const state = await view()
      return state.linkPreview.previewTabId === null && !state.tabs[nextPreview]
    })
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('link preview: pinned tabs keep same-host same-tab links in the tab, private previews are not restored, profile change keeps the preview', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    const tabId = await createLoadedTab(page, view, `${server.url}/page2`)
    await invokeFromPage(page, 'tabs.pinToggle', { tabId })
    await waitFor(async () => (await view()).placements[tabId]?.kind === 'pinned')
    await clickInTab(app, tabId, '#back')
    await waitFor(async () => {
      const state = await view()
      return state.linkPreview.previewTabId === null && state.tabs[tabId].record.url.endsWith('/page1')
    })

    const profileResult = (await invokeFromPage(page, 'profiles.create', { name: 'Work', emoji: '💼' })) as { ok: boolean }
    expect(profileResult.ok).toBe(true)
    const work = (await view()).profiles.find((profile) => profile.name === 'Work')
    expect(work).toBeTruthy()
    await clickInTab(app, tabId, '#popup')
    await waitFor(async () => Boolean((await view()).linkPreview.previewTabId))
    const previewId = (await view()).linkPreview.previewTabId as string
    await expect(page.locator('.tab-preview-badge')).toHaveCount(1)
    await invokeFromPage(page, 'tabs.makeEssential', { tabId })
    await waitFor(async () => Object.values((await view()).placements).some((placement) => placement.kind === 'essential' && placement.spaceId === null))
    await expect(page.locator('.essential-preview-badge')).toHaveCount(1)
    await invokeFromPage(page, 'tabs.openInProfile', { tabId: previewId, profileId: work?.id })
    await waitFor(async () => {
      const state = await view()
      return state.linkPreview.previewTabId === previewId && state.tabs[previewId].record.profileId === work?.id && state.tabs[previewId].runtime.loaded
    })
    await waitFor(async () => {
      const contents = await childOrder(app)
      const preview = contents.urls.findIndex((url) => url.includes('/popup'))
      return preview >= 0 && contents.visible[preview]
    })
    await app.evaluate(
      async (_electron, id: string) => {
        const hook = (globalThis as Record<string, unknown>).__polaE2E as {
          getTabManager: () => { closePreview: (tabId: string, options: { remember: boolean; focus: boolean }) => boolean }
        }
        hook.getTabManager().closePreview(id, { remember: false, focus: true })
      },
      previewId
    )
    await waitFor(async () => (await view()).linkPreview.previewTabId === null)

    const privateTab = (await invokeFromPage(page, 'private.openUrl', { url: `${server.url}/page1` })) as { ok: boolean; result: string }
    expect(privateTab.ok).toBe(true)
    await waitFor(async () => {
      const state = await view()
      return state.activeTabId === privateTab.result && state.tabs[privateTab.result]?.runtime.loaded === true
    })
    await clickInTab(app, privateTab.result, '#popup')
    await waitFor(async () => Boolean((await view()).linkPreview.previewTabId))
    const privatePreview = (await view()).linkPreview.previewTabId as string
    expect((await view()).tabs[privatePreview].record.profileId).toBe('private')
    await pressKey(app, { keyCode: 'W', modifiers: ['meta'] })
    await waitFor(async () => (await view()).linkPreview.previewTabId === null)
    await pressKey(app, { keyCode: 'W', modifiers: ['meta'] })
    await waitFor(async () => !(await view()).tabs[privateTab.result])
    const tabsBefore = Object.keys((await view()).tabs).length
    await pressKey(app, { keyCode: 'T', modifiers: ['shift', 'meta'] })
    await new Promise((resolve) => setTimeout(resolve, 400))
    const state = await view()
    expect(Object.keys(state.tabs).length).toBe(tabsBefore)
    expect(state.tabs[privatePreview]).toBeUndefined()
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('link preview: a download link does not leave an empty preview', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    const tabId = await createLoadedTab(page, view, `${server.url}/page1`)
    await invokeFromPage(page, 'shell.updateSettings', { patch: { downloadPrompt: 'never' } })
    await execInTab(
      app,
      tabId,
      `(() => {
        const link = document.createElement('a')
        link.id = 'download-link'
        link.href = '/file.bin'
        link.target = '_blank'
        link.textContent = 'download'
        document.body.appendChild(link)
        return true
      })()`
    )
    await clickInTab(app, tabId, '#download-link')
    await waitFor(async () => {
      const state = await view()
      return Object.values(state.tabs).every((tab) => !tab.record.previewOf) && state.linkPreview.previewTabId === null
    })
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('link preview: external same-tab links open a preview from pinned and essential tabs, from a normal tab they navigate', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    const port = new URL(server.url).port
    const external = `http://localhost:${port}/another`
    const setBackHref = async (tabId: string): Promise<void> => {
      await execInTab(
        app,
        tabId,
        `(() => {
          const link = document.getElementById('back')
          link.href = ${JSON.stringify(external)}
          return true
        })()`
      )
    }

    const normalId = await createLoadedTab(page, view, `${server.url}/page2`)
    await setBackHref(normalId)
    await clickInTab(app, normalId, '#back')
    await waitFor(async () => {
      const state = await view()
      return state.linkPreview.previewTabId === null && state.tabs[normalId].record.url.includes('/another')
    })

    const pinnedId = await createLoadedTab(page, view, `${server.url}/page2`)
    await invokeFromPage(page, 'tabs.pinToggle', { tabId: pinnedId })
    await waitFor(async () => (await view()).placements[pinnedId]?.kind === 'pinned')
    await setBackHref(pinnedId)
    await clickInTab(app, pinnedId, '#back')
    await waitFor(async () => {
      const state = await view()
      const previewId = state.linkPreview?.previewTabId
      return Boolean(previewId && state.tabs[previewId]?.record.previewOf === pinnedId && state.tabs[previewId].record.url.includes('/another'))
    })
    const pinnedPreview = (await view()).linkPreview.previewTabId as string
    expect((await view()).tabs[pinnedId].record.url.endsWith('/page2')).toBe(true)
    await waitFor(async () => (await view()).tabs[pinnedPreview].runtime.loaded)
    await invokeFromPage(page, 'linkPreview.close')
    await waitFor(async () => (await view()).linkPreview.previewTabId === null)

    await invokeFromPage(page, 'tabs.makeEssential', { tabId: pinnedId })
    await waitFor(async () => (await view()).placements[pinnedId]?.kind === 'essential')
    await clickInTab(app, pinnedId, '#back')
    await waitFor(async () => {
      const state = await view()
      const previewId = state.linkPreview?.previewTabId
      return Boolean(previewId && state.tabs[previewId]?.record.previewOf === pinnedId && state.tabs[previewId].record.url.includes('/another'))
    })
    expect((await view()).tabs[pinnedId].record.url.endsWith('/page2')).toBe(true)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('link preview: returning to the tab activates it once and keeps the preview above the overlay', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    const tabId = await createLoadedTab(page, view, `${server.url}/page1`)
    const otherId = await createLoadedTab(page, view, `${server.url}/page2`)
    await invokeFromPage(page, 'tabs.activate', { tabId })
    await waitFor(async () => (await view()).activeTabId === tabId)
    await clickInTab(app, tabId, '#popup')
    await waitFor(async () => Boolean((await view()).linkPreview?.previewTabId))
    const previewId = (await view()).linkPreview.previewTabId as string
    await waitFor(async () => (await view()).tabs[previewId]?.runtime.loaded === true)

    await invokeFromPage(page, 'tabs.activate', { tabId: otherId })
    await waitFor(async () => (await view()).activeTabId === otherId)

    await app.evaluate(() => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as {
        getTabManager: () => { applyActiveTab: (tabId: string | null) => void }
      }
      const manager = hook.getTabManager()
      const original = manager.applyActiveTab.bind(manager)
      const counter = { calls: 0 }
      ;(globalThis as Record<string, unknown>).__previewActivations = counter
      manager.applyActiveTab = (id: string | null) => {
        counter.calls += 1
        original(id)
      }
    })
    const activations = () =>
      app.evaluate(() => ((globalThis as Record<string, unknown>).__previewActivations as { calls: number }).calls)
    const stackedCorrectly = async () => {
      const contents = await childOrder(app)
      const base = contents.urls.findIndex((url) => url.endsWith('/page1'))
      const overlay = contents.urls.findIndex((url) => url.includes('/linkpreview/index.html'))
      const preview = contents.urls.findIndex((url) => url.endsWith('/popup'))
      return base >= 0 && overlay > base && preview > overlay && contents.visible[overlay] && contents.visible[preview]
    }

    await invokeFromPage(page, 'tabs.activate', { tabId })
    await waitFor(async () => {
      const state = await view()
      return state.activeTabId === tabId && state.linkPreview.previewTabId === previewId
    })
    // A fixed wait: a feedback loop with the extension library would keep activating the tab.
    await new Promise((resolve) => setTimeout(resolve, 500))
    expect(await activations()).toBe(1)
    expect(await stackedCorrectly()).toBe(true)

    await invokeFromPage(page, 'tabs.activate', { tabId })
    await new Promise((resolve) => setTimeout(resolve, 500))
    expect(await stackedCorrectly()).toBe(true)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})
