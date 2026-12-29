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

async function loadInTab(
  app: Awaited<ReturnType<typeof launchApp>>['app'],
  tabId: string,
  url: string
): Promise<void> {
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
    { tabId, url }
  )
}

async function siteSettingsEval(
  app: Awaited<ReturnType<typeof launchApp>>['app'],
  code: string
): Promise<unknown> {
  return app.evaluate(async (electronModule, payload) => {
    const contents = electronModule.webContents
      .getAllWebContents()
      .find((item) => item.getURL().includes('/sitesettings/index.html'))
    if (!contents || contents.isDestroyed()) {
      return null
    }
    return contents.executeJavaScript(payload)
  }, code)
}

async function siteSettingsViewBounds(
  app: Awaited<ReturnType<typeof launchApp>>['app']
): Promise<{ visible: boolean; bounds: Electron.Rectangle; width: number; height: number } | null> {
  return app.evaluate((electronModule) => {
    const window = electronModule.BrowserWindow.getAllWindows().find((item) =>
      item.webContents.getURL().includes('/sidebar/index.html')
    )
    if (!window || window.isDestroyed()) {
      return null
    }
    const created = window.contentView.children.find(
      (child) =>
        'webContents' in child && child.webContents?.getURL().includes('/sitesettings/index.html')
    ) as Electron.WebContentsView | undefined
    if (!created) {
      return null
    }
    const [width, height] = window.getContentSize()
    return {
      visible: created.getVisible(),
      bounds: created.getBounds(),
      width,
      height
    }
  })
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
    expect(info.text).toContain('Remember this choice for this site')
    const checkboxChecked = await app.evaluate(async (_electron, id) => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as {
        getTabManager: () => { getWebContents: (tabId: string) => Electron.WebContents | null }
      }
      const webContents = hook.getTabManager().getWebContents(id)
      if (!webContents) {
        return null
      }
      return (await webContents.executeJavaScript(
        "(() => { const box = document.querySelector('.drm-remember input[type=checkbox]'); return box ? box.checked : null })()"
      )) as boolean | null
    }, tabId)
    expect(checkboxChecked).toBe(false)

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

test('drm: key-system warning continues with optional remember and resets from centered site settings', async () => {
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
    await loadInTab(app, tabId, targetUrl)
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

    const withoutRemember = await invokeFromPage(page, 'drm.continue', { tabId, remember: false })
    expect(withoutRemember).toEqual({ ok: true, result: true })
    await waitFor(async () => (await tabUrl(app, tabId)) === targetUrl, 10000)
    await waitFor(async () => (await execInTab(app, tabId, 'document.title')) === 'DRM test')
    await new Promise((resolve) => setTimeout(resolve, 500))
    expect(await tabUrl(app, tabId)).toBe(targetUrl)

    await loadInTab(app, tabId, `${server.url}/page1`)
    await waitFor(async () => (await execInTab(app, tabId, 'document.title')) === 'Page one', 10000)
    await loadInTab(app, tabId, targetUrl)
    await waitFor(async () => (await tabUrl(app, tabId)).startsWith('pola-drm://warning/'), 10000)

    const continued = await invokeFromPage(page, 'drm.continue', { tabId, remember: true })
    expect(continued).toEqual({ ok: true, result: true })
    await waitFor(async () => (await tabUrl(app, tabId)) === targetUrl, 10000)
    await waitFor(async () => (await execInTab(app, tabId, 'document.title')) === 'DRM test')
    await new Promise((resolve) => setTimeout(resolve, 500))
    expect(await tabUrl(app, tabId)).toBe(targetUrl)
    const state = await view()
    expect(state.tabs[tabId].record.url).toBe(targetUrl)

    const second = await invokeFromPage(page, 'drm.continue', { tabId })
    expect(second).toEqual({ ok: true, result: false })

    await loadInTab(app, tabId, `${server.url}/page1`)
    await waitFor(async () => (await execInTab(app, tabId, 'document.title')) === 'Page one', 10000)
    await loadInTab(app, tabId, targetUrl)
    await waitFor(async () => (await execInTab(app, tabId, 'document.title')) === 'DRM test', 10000)
    await new Promise((resolve) => setTimeout(resolve, 500))
    expect(await tabUrl(app, tabId)).toBe(targetUrl)

    const opened = await invokeFromPage(page, 'drm.openSiteSettings', { tabId })
    expect(opened).toEqual({ ok: true, result: true })
    await waitFor(async () => {
      const value = await siteSettingsEval(
        app,
        "(() => { const modal = document.querySelector('.site-settings-modal'); return modal ? modal.textContent : '' })()"
      )
      return typeof value === 'string' && value.includes('Settings for 127.0.0.1')
    })
    const overlay = await siteSettingsViewBounds(app)
    expect(overlay).not.toBeNull()
    expect(overlay?.visible).toBe(true)
    expect(overlay?.bounds.x).toBe(0)
    expect(overlay?.bounds.y).toBe(0)
    expect(overlay?.bounds.width).toBe(overlay?.width)
    expect(overlay?.bounds.height).toBe(overlay?.height)
    const checkedBefore = await siteSettingsEval(
      app,
      "([...document.querySelectorAll('.site-settings-section')].find((section) => section.textContent.includes('Protected content')).querySelector('.ui-switch'))?.getAttribute('aria-checked') ?? ''"
    )
    expect(checkedBefore).toBe('true')
    await siteSettingsEval(app, "([...document.querySelectorAll('.site-settings-section')].find((section) => section.textContent.includes('Protected content')).querySelector('.ui-switch')).click()")
    await waitFor(async () => {
      const checked = await siteSettingsEval(
        app,
        "([...document.querySelectorAll('.site-settings-section')].find((section) => section.textContent.includes('Protected content')).querySelector('.ui-switch'))?.getAttribute('aria-checked') ?? ''"
      )
      return checked === 'false'
    })
    await siteSettingsEval(
      app,
      "document.querySelector('.site-settings-modal .ui-icon-button').click()"
    )
    await waitFor(async () => (await view()).siteSettings === null)
    await waitFor(async () => {
      const current = await siteSettingsViewBounds(app)
      return current === null || current.visible === false
    })

    await loadInTab(app, tabId, `${server.url}/page1`)
    await waitFor(async () => (await execInTab(app, tabId, 'document.title')) === 'Page one', 10000)
    await loadInTab(app, tabId, targetUrl)
    await waitFor(async () => (await tabUrl(app, tabId)).startsWith('pola-drm://warning/'), 10000)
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
