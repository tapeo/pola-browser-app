import { test, expect } from '@playwright/test'
import { cleanupUserData, execInTab, invokeFromPage, launchApp, waitFor } from '../harness/app'
import { startServer } from '../harness/server'

async function tabUrl(
  app: Awaited<ReturnType<typeof launchApp>>['app'],
  tabId: string
): Promise<string> {
  return app.evaluate((_electron, id) => {
    const hook = (globalThis as Record<string, unknown>).__polaE2E as {
      getTabManager: () => { getWebContents: (tabId: string) => Electron.WebContents | null }
    }
    const webContents = hook.getTabManager().getWebContents(id)
    if (!webContents || webContents.isDestroyed()) {
      return ''
    }
    return webContents.getURL()
  }, tabId)
}

test('drm: Widevine request shows the warning page in the tab', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const state = await view()
      const tabId = state.activeTabId
      return Boolean(tabId && state.tabs[tabId]?.runtime.loaded && state.tabs[tabId].record.url === `${server.url}/page1`)
    })
    const tabId = (await view()).activeTabId as string
    await waitFor(async () => (await execInTab(app, tabId, 'document.title')) === 'Page one')
    const targetUrl = `${server.url}/drm`
    await app.evaluate(
      (_electron, payload) => {
        const hook = (globalThis as Record<string, unknown>).__polaE2E as {
          getTabManager: () => { getWebContents: (tabId: string) => Electron.WebContents | null }
        }
        const webContents = hook.getTabManager().getWebContents(payload.tabId)
        if (webContents) {
          void webContents.loadURL(payload.url)
        }
      },
      { tabId, url: targetUrl }
    )
    await waitFor(async () => (await tabUrl(app, tabId)).startsWith('pola-drm://warning/'), 10000)
    await waitFor(async () => {
      const state = await view()
      return state.tabs[tabId]?.runtime.canGoBack === true
    })
    const state = await view()
    expect(state.tabs[tabId].record.url).toBe(`${server.url}/drm`)

    await waitFor(async () => {
      const text = await app.evaluate(async (_electron, id) => {
        const hook = (globalThis as Record<string, unknown>).__polaE2E as {
          getTabManager: () => { getWebContents: (tabId: string) => Electron.WebContents | null }
        }
        const webContents = hook.getTabManager().getWebContents(id)
        if (!webContents) {
          return ''
        }
        return (await webContents.executeJavaScript(
          'document.body ? document.body.innerText : ""'
        )) as string
      }, tabId)
      return text.includes('DRM is not supported in this build of Pola')
    }, 10000)

    const info = await app.evaluate(async (_electron, id) => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as {
        getTabManager: () => { getWebContents: (tabId: string) => Electron.WebContents | null }
      }
      const webContents = hook.getTabManager().getWebContents(id)
      if (!webContents) {
        return { url: '', text: '' }
      }
      const text = (await webContents.executeJavaScript('document.body.innerText')) as string
      return { url: webContents.getURL(), text }
    }, tabId)
    expect(info.url.startsWith('pola-drm://warning/')).toBe(true)
    expect(info.text).toContain('DRM is not supported in this build of Pola')
    expect(info.text).toContain(`${server.url}/drm`)
    expect(info.text).toContain('Open the same URL in another browser')
    expect(info.text).toContain('Or stay in Pola')
    expect(info.text).toContain('Continue without DRM')

    const refused = await invokeFromPage(page, 'drm.openInBrowser', { tabId, browserId: 'pola' })
    expect(refused).toEqual({ ok: true, result: false })

    const back = await invokeFromPage(page, 'drm.back', { tabId })
    expect(back).toEqual({ ok: true, result: true })
    await waitFor(async () => (await tabUrl(app, tabId)) === `${server.url}/page1`, 10000)
    const afterBack = await view()
    expect(afterBack.tabs[tabId].record.url).toBe(`${server.url}/page1`)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('drm: key-system warning can continue to the site anyway', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const state = await view()
      const tabId = state.activeTabId
      return Boolean(tabId && state.tabs[tabId]?.runtime.loaded && state.tabs[tabId].record.url === `${server.url}/page1`)
    })
    const tabId = (await view()).activeTabId as string
    const targetUrl = `${server.url}/drm`
    await app.evaluate(
      (_electron, payload) => {
        const hook = (globalThis as Record<string, unknown>).__polaE2E as {
          getTabManager: () => { getWebContents: (tabId: string) => Electron.WebContents | null }
        }
        const webContents = hook.getTabManager().getWebContents(payload.tabId)
        if (webContents) {
          void webContents.loadURL(payload.url)
        }
      },
      { tabId, url: targetUrl }
    )
    await waitFor(async () => (await tabUrl(app, tabId)).startsWith('pola-drm://warning/'), 10000)
    await waitFor(async () => {
      const text = await app.evaluate(async (_electron, id) => {
        const hook = (globalThis as Record<string, unknown>).__polaE2E as {
          getTabManager: () => { getWebContents: (tabId: string) => Electron.WebContents | null }
        }
        const webContents = hook.getTabManager().getWebContents(id)
        if (!webContents) {
          return ''
        }
        return (await webContents.executeJavaScript(
          'document.body ? document.body.innerText : ""'
        )) as string
      }, tabId)
      return text.includes('Continue without DRM')
    }, 10000)

    const continued = await invokeFromPage(page, 'drm.continue', { tabId })
    expect(continued).toEqual({ ok: true, result: true })
    await waitFor(async () => (await tabUrl(app, tabId)) === targetUrl, 10000)
    await waitFor(async () => (await execInTab(app, tabId, 'document.title')) === 'DRM test')
    await new Promise((resolve) => setTimeout(resolve, 500))
    expect(await tabUrl(app, tabId)).toBe(targetUrl)
    const state = await view()
    expect(state.tabs[tabId].record.url).toBe(targetUrl)

    const second = await invokeFromPage(page, 'drm.continue', { tabId })
    expect(second).toEqual({ ok: true, result: false })
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('drm: clearkey requests stay on the page without the warning', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/clearkey` })
    await waitFor(async () => {
      const state = await view()
      const tabId = state.activeTabId
      return Boolean(tabId && state.tabs[tabId]?.runtime.loaded && state.tabs[tabId].record.url === `${server.url}/clearkey`)
    })
    const tabId = (await view()).activeTabId as string
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(await tabUrl(app, tabId)).toBe(`${server.url}/clearkey`)
    const text = await app.evaluate(async (_electron, id) => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as {
        getTabManager: () => { getWebContents: (tabId: string) => Electron.WebContents | null }
      }
      const webContents = hook.getTabManager().getWebContents(id)
      if (!webContents) {
        return ''
      }
      return (await webContents.executeJavaScript('document.title')) as string
    }, tabId)
    expect(text).toBe('Clear key test')
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})
