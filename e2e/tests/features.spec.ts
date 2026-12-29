import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { test, expect } from '@playwright/test'
import { cleanupUserData, execInTab, invokeFromPage, launchApp, pressKey, waitFor, waitForWindow } from '../harness/app'
import { startServer } from '../harness/server'

test('media: bar when the playing tab is not visible, play/pause, mute', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/media` })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].runtime.loaded && current.tabs[id].record.url.includes('/media'))
    })
    const mediaTab = (await view()).activeTabId as string
    await execInTab(app, mediaTab, "document.getElementById('audio').play()")
    await waitFor(async () => (await view()).tabs[mediaTab].runtime.audible === true, 10000)
    await new Promise((resolve) => setTimeout(resolve, 1300))

    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    const otherTab = (await view()).activeTabId as string
    await waitFor(async () => {
      const current = await view()
      return current.activeTabId !== null && current.activeTabId !== mediaTab && Boolean(current.mediaBar)
    }, 10000)
    await waitFor(async () => {
      const current = await view()
      return Boolean(current.mediaBar && current.mediaBar.title === 'Test track' && current.mediaBar.artist === 'Test artist')
    }, 10000)
    const bar = (await view()).mediaBar
    expect(bar?.canPlayPause).toBe(true)
    expect(bar?.canPrev).toBe(true)
    expect(bar?.canNext).toBe(true)
    expect(bar?.playing).toBe(true)

    await invokeFromPage(page, 'media.playPause', { tabId: mediaTab })
    await waitFor(async () => (await execInTab(app, mediaTab, "document.getElementById('audio').paused")) === true)
    await waitFor(async () => {
      const current = await view()
      return Boolean(current.mediaBar && current.mediaBar.playing === false)
    }, 8000)
    await invokeFromPage(page, 'media.playPause', { tabId: mediaTab })
    await waitFor(async () => (await execInTab(app, mediaTab, "document.getElementById('audio').paused")) === false)
    await waitFor(async () => {
      const current = await view()
      return Boolean(current.mediaBar && current.mediaBar.playing === true)
    }, 8000)

    await invokeFromPage(page, 'media.muteToggle', { tabId: mediaTab })
    await waitFor(async () => (await view()).mutedTabs[mediaTab] === true)
    const muted = await app.evaluate(({ BrowserWindow }, payload) => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as { getTabManager: () => { getWebContents: (id: string) => Electron.WebContents | null } }
      return hook.getTabManager().getWebContents(payload)?.isAudioMuted() ?? null
    }, mediaTab)
    expect(muted).toBe(true)

    const tabCount = Object.keys((await view()).tabs).length
    await invokeFromPage(page, 'media.dismiss', { tabId: mediaTab })
    await waitFor(async () => (await view()).mediaBar === null)
    expect(await execInTab(app, mediaTab, "document.getElementById('audio').paused")).toBe(false)
    const afterDismiss = await view()
    expect(Object.keys(afterDismiss.tabs).length).toBe(tabCount)
    expect(Boolean(afterDismiss.tabs[mediaTab])).toBe(true)

    await invokeFromPage(page, 'media.playPause', { tabId: mediaTab })
    await waitFor(async () => (await execInTab(app, mediaTab, "document.getElementById('audio').paused")) === true)
    await invokeFromPage(page, 'media.playPause', { tabId: mediaTab })
    await waitFor(async () => (await execInTab(app, mediaTab, "document.getElementById('audio').paused")) === false)
    await new Promise((resolve) => setTimeout(resolve, 400))
    expect((await view()).mediaBar).toBeNull()

    await invokeFromPage(page, 'tabs.activate', { tabId: otherTab })
    await waitFor(async () => (await view()).activeTabId === otherTab)
    await invokeFromPage(page, 'tabs.activate', { tabId: mediaTab })
    await waitFor(async () => (await view()).activeTabId === mediaTab)
    await waitFor(async () => (await view()).mediaBar === null)
    const pipResult = await invokeFromPage(page, 'media.pip', { tabId: mediaTab })
    expect((pipResult as { ok: boolean }).ok).toBe(true)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('media: call without media elements has no play/pause and stays dismissed', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/call` })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].runtime.loaded && current.tabs[id].record.url.includes('/call'))
    })
    const callTab = (await view()).activeTabId as string
    await execInTab(app, callTab, 'window.setSound(true)')
    await waitFor(async () => (await view()).tabs[callTab].runtime.audible === true, 10000)

    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    const otherTab = (await view()).activeTabId as string
    await waitFor(async () => {
      const current = await view()
      return current.activeTabId !== null && current.activeTabId !== callTab && Boolean(current.mediaBar)
    }, 15000)
    const bar = (await view()).mediaBar
    expect(bar?.canPlayPause).toBe(false)

    await execInTab(app, callTab, 'window.setSound(false)')
    await waitFor(async () => (await view()).tabs[callTab].runtime.audible === false, 5000)
    await new Promise((resolve) => setTimeout(resolve, 6000))
    expect((await view()).mediaBar).not.toBeNull()

    await invokeFromPage(page, 'media.dismiss', { tabId: callTab })
    await waitFor(async () => (await view()).mediaBar === null)
    await new Promise((resolve) => setTimeout(resolve, 6000))
    await execInTab(app, callTab, 'window.setSound(true)')
    await waitFor(async () => (await view()).tabs[callTab].runtime.audible === true, 5000)
    await new Promise((resolve) => setTimeout(resolve, 6500))
    expect((await view()).mediaBar).toBeNull()
    expect((await view()).activeTabId).toBe(otherTab)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('video: Picture-in-Picture', { tag: '@window' }, async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/media` })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].runtime.loaded)
    })
    const mediaTab = (await view()).activeTabId as string
    await execInTab(app, mediaTab, "(document.getElementById('video').muted = true, document.getElementById('video').play(), 1)")
    await waitFor(async () => (await execInTab(app, mediaTab, "document.getElementById('video').paused")) === false, 10000)
    await new Promise((resolve) => setTimeout(resolve, 1300))
    expect((await view()).mediaBar).toBeNull()
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const current = await view()
      return current.activeTabId !== null && current.activeTabId !== mediaTab
    })
    await new Promise((resolve) => setTimeout(resolve, 600))
    expect((await view()).mediaBar).toBeNull()
    await invokeFromPage(page, 'media.pip', { tabId: mediaTab })
    await waitFor(async () => (await execInTab(app, mediaTab, 'document.pictureInPictureElement !== null')) === true, 8000)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('video: HTML5 full screen', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/media` })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].runtime.loaded)
    })
    const mediaTab = (await view()).activeTabId as string
    await execInTab(app, mediaTab, '(document.getElementById("video").requestFullscreen(), 1)', true)
    await waitFor(async () => (await view()).htmlFullScreen === true, 8000)
    await execInTab(app, mediaTab, '(document.exitFullscreen(), 1)', true)
    await waitFor(async () => (await view()).htmlFullScreen === false, 8000)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('popup: window.open without size becomes a preview with opener, sized window stays a window', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].runtime.loaded)
    })
    const firstTab = (await view()).activeTabId as string
    await waitFor(async () => (await execInTab(app, firstTab, 'document.title')) === 'Page one')
    await execInTab(app, firstTab, "(document.getElementById('blank').click(), 1)", true)
    await waitFor(async () => {
      const current = await view()
      const previewId = current.linkPreview?.previewTabId
      return Boolean(previewId && current.tabs[previewId]?.record.previewOf === firstTab && current.tabs[previewId].runtime.loaded)
    }, 10000)
    const previewId = (await view()).linkPreview.previewTabId as string
    expect((await view()).tabs[previewId].record.url.endsWith('/page2')).toBe(true)
    expect((await view()).activeTabId).toBe(firstTab)
    await waitFor(async () => (await execInTab(app, previewId, 'document.title')) === 'Page two', 10000)
    expect(await execInTab(app, previewId, 'window.opener !== null')).toBe(true)

    const windowsBefore = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)
    await execInTab(app, previewId, "(window.open('/page2','','width=420,height=320'), 1)", true)
    await waitFor(async () => {
      const windows = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)
      return windows === windowsBefore + 1
    }, 10000)
    await waitFor(async () => {
      const found = await app.evaluate(({ BrowserWindow }) => {
        const all = BrowserWindow.getAllWindows()
        const child = all.find((win) => win.webContents.getURL().includes('/page2'))
        if (!child) {
          return false
        }
        const info = { url: child.webContents.getURL(), size: child.getContentBounds() }
        ;(globalThis as Record<string, unknown>).__polaPopupInfo = info
        child.close()
        return true
      })
      return found
    }, 10000)
    const popupInfo = (await app.evaluate(() => (globalThis as Record<string, unknown>).__polaPopupInfo)) as { url: string; size: { width: number; height: number } }
    expect(popupInfo.url).toContain('/page2')
    expect(popupInfo.size.width).toBe(420)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('popup: anchor link opens a preview, modifier click opens a loading background tab, links inside a preview open a tab, noopener preview has no opener', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].runtime.loaded)
    })
    const firstTab = (await view()).activeTabId as string
    await waitFor(async () => (await execInTab(app, firstTab, 'document.title')) === 'Page one')
    await execInTab(app, firstTab, "(document.getElementById('popup').click(), 1)", true)
    await waitFor(async () => {
      const current = await view()
      const previewId = current.linkPreview?.previewTabId
      return Boolean(previewId && current.tabs[previewId]?.record.previewOf === firstTab && current.tabs[previewId].runtime.loaded)
    }, 10000)
    const previewId = (await view()).linkPreview.previewTabId as string
    await waitFor(async () => (await execInTab(app, previewId, 'location.pathname')) === '/popup', 10000)
    expect((await view()).activeTabId).toBe(firstTab)
    const previewVisible = await app.evaluate((_electron, tabId) => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as {
        getTabManager: () => { runtimes: Map<string, { view: Electron.WebContentsView | null }> }
      }
      const entry = hook.getTabManager().runtimes.get(tabId)
      return Boolean(entry?.view?.getVisible())
    }, previewId)
    expect(previewVisible).toBe(true)

    const rect = (await execInTab(
      app,
      firstTab,
      "(() => { const r = document.getElementById('popup').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()"
    )) as { x: number; y: number }
    const modifierFlag = process.platform === 'darwin' ? 4 : 2
    await app.evaluate(
      async (_electron, payload: { tabId: string; x: number; y: number; modifiers: number }) => {
        const hook = (globalThis as Record<string, unknown>).__polaE2E as {
          getTabManager: () => { getWebContents: (tabId: string) => Electron.WebContents | null }
        }
        const wc = hook.getTabManager().getWebContents(payload.tabId)
        if (!wc) {
          return
        }
        wc.focus()
        const x = Math.round(payload.x)
        const y = Math.round(payload.y)
        wc.debugger.attach('1.3')
        await wc.debugger.sendCommand('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
        for (const type of ['mousePressed', 'mouseReleased']) {
          await wc.debugger.sendCommand('Input.dispatchMouseEvent', {
            type,
            x,
            y,
            button: 'left',
            clickCount: 1,
            modifiers: payload.modifiers
          })
        }
        wc.debugger.detach()
      },
      { tabId: firstTab, x: rect.x, y: rect.y, modifiers: modifierFlag }
    )
    await waitFor(async () => {
      const current = await view()
      return Object.keys(current.tabs).length === 3 && current.activeTabId === firstTab
    }, 10000)
    const backgroundTab = Object.keys((await view()).tabs).find((id) => id !== firstTab && id !== previewId) as string
    await waitFor(async () => {
      const state = (await app.evaluate((_electron, tabId) => {
        const hook = (globalThis as Record<string, unknown>).__polaE2E as {
          getTabManager: () => { getWebContents: (id: string) => Electron.WebContents | null }
        }
        const wc = hook.getTabManager().getWebContents(tabId)
        if (!wc) {
          return null
        }
        return { url: wc.getURL(), loading: wc.isLoading() }
      }, backgroundTab)) as { url: string; loading: boolean } | null
      return Boolean(state && state.url.includes('/popup') && state.loading === false)
    }, 10000)

    await execInTab(app, previewId, "(window.open('/page2'), 1)", true)
    await waitFor(async () => {
      const current = await view()
      const active = current.activeTabId
      return Boolean(active && active !== firstTab && active !== previewId && current.tabs[active]?.record.url.endsWith('/page2') && current.tabs[active].runtime.loaded)
    }, 10000)
    const insideTab = (await view()).activeTabId as string
    expect((await view()).tabs[insideTab].record.previewOf).toBeUndefined()

    await invokeFromPage(page, 'tabs.activate', { tabId: firstTab })
    await waitFor(async () => (await view()).activeTabId === firstTab)
    await invokeFromPage(page, 'linkPreview.close')
    await waitFor(async () => (await view()).linkPreview.previewTabId === null && !(await view()).tabs[previewId])

    await execInTab(app, firstTab, "(window.open('/page2', '_blank', 'noopener,noreferrer'), 1)", true)
    await waitFor(async () => {
      const current = await view()
      const nextPreview = current.linkPreview?.previewTabId
      return Boolean(nextPreview && current.tabs[nextPreview]?.record.url.endsWith('/page2') && current.tabs[nextPreview].runtime.loaded)
    }, 10000)
    const noopenerPreview = (await view()).linkPreview.previewTabId as string
    expect(await execInTab(app, noopenerPreview, 'window.opener === null')).toBe(true)
    const windowsAfter = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)
    expect(windowsAfter).toBe(1)

    for (const tabId of [backgroundTab, insideTab]) {
      await invokeFromPage(page, 'tabs.close', { tabId })
    }
    await invokeFromPage(page, 'linkPreview.close')
    await waitFor(async () => Object.keys((await view()).tabs).length === 1, 10000)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('shortcuts: keybindings.json applies at once, disable and restore', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view } = launched
    const filePath = (await view()).keybindings.filePath
    expect(fs.existsSync(filePath)).toBe(true)
    fs.writeFileSync(filePath, JSON.stringify({ 'tabs.new': 'Alt+Cmd+N' }), 'utf8')
    await waitFor(async () => {
      const command = (await view()).keybindings.commands.find((item) => item.id === 'tabs.new')
      return Boolean(command && command.keys.length === 1 && command.keys[0] === 'Alt+Cmd+N')
    }, 8000)
    await waitFor(async () => {
      const command = (await view()).keybindings.commands.find((item) => item.id === 'tabs.new')
      return Boolean(command && !command.keys.includes('Cmd+T'))
    })

    await pressKey(launched.app, { keyCode: 'N', modifiers: ['alt', 'meta'] })
    await waitFor(async () => (await view()).newTab.open === true)
    await invokeFromPage(page, 'navigation.closeNewTab', {})
    await waitFor(async () => (await view()).newTab.open === false)

    const setResult = await invokeFromPage(page, 'keybindings.set', { commandId: 'media.pip', keys: null })
    expect((setResult as { ok: boolean }).ok).toBe(true)
    await waitFor(async () => {
      const command = (await view()).keybindings.commands.find((item) => item.id === 'media.pip')
      return Boolean(command && command.disabled)
    })
    await invokeFromPage(page, 'keybindings.resetAll')
    await waitFor(async () => {
      const state = await view()
      const tabsNew = state.keybindings.commands.find((item) => item.id === 'tabs.new')
      const pip = state.keybindings.commands.find((item) => item.id === 'media.pip')
      return Boolean(tabsNew && tabsNew.keys.includes('Cmd+T') && pip && pip.keys.includes('Alt+Cmd+P'))
    })
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('focus: address, new tab and find shortcuts move keyboard focus', { tag: '@window' }, async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].runtime.loaded)
    })
    const tabId = (await view()).activeTabId as string
    const webContentsIds = async () => {
      return (await app.evaluate(
        (electronModule, payload: { tabId: string }) => {
          const focused = electronModule.webContents.getFocusedWebContents()
          const hook = (globalThis as Record<string, unknown>).__polaE2E as {
            getMainWindow: () => Electron.BrowserWindow
            getTabManager: () => { getWebContents: (id: string) => Electron.WebContents | null }
          }
          const newtab = electronModule.webContents
            .getAllWebContents()
            .find((contents) => contents.getURL().includes('/newtab/index.html'))
          return {
            focused: focused ? focused.id : null,
            main: hook.getMainWindow().webContents.id,
            tab: hook.getTabManager().getWebContents(payload.tabId)?.id ?? null,
            newtab: newtab ? newtab.id : null
          }
        },
        { tabId }
      )) as { focused: number | null; main: number; tab: number | null; newtab: number | null }
    }

    await waitFor(async () => (await webContentsIds()).focused === (await webContentsIds()).tab)

    await pressKey(app, { keyCode: 'L', modifiers: ['meta'] })
    await waitFor(async () => {
      const state = await view()
      return state.newTab.open === true && state.newTab.mode === 'edit'
    })
    let ids = await webContentsIds()
    expect(ids.focused).toBe(ids.newtab)
    await invokeFromPage(page, 'navigation.closeNewTab', {})
    await waitFor(async () => (await view()).newTab.open === false)
    await waitFor(async () => (await webContentsIds()).focused === (await webContentsIds()).tab)

    await pressKey(app, { keyCode: 'T', modifiers: ['meta'] })
    await waitFor(async () => (await view()).newTab.open === true)
    ids = await webContentsIds()
    expect(ids.focused).toBe(ids.newtab)

    await invokeFromPage(page, 'navigation.closeNewTab', {})
    await waitFor(async () => (await view()).newTab.open === false)
    await waitFor(async () => (await webContentsIds()).focused === (await webContentsIds()).tab)

    await pressKey(app, { keyCode: 'F', modifiers: ['meta'] })
    await waitFor(async () => {
      const focused = await page.evaluate(() => document.activeElement?.className ?? '')
      return focused.includes('find-input')
    })
    ids = await webContentsIds()
    expect(ids.focused).toBe(ids.main)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('extensions: load unpacked folder and remove', async () => {
  const server = await startServer()
  const extensionDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-ext-'))
  fs.writeFileSync(
    path.join(extensionDir, 'manifest.json'),
    JSON.stringify({
      manifest_version: 3,
      name: 'Pola Test Extension',
      version: '1.0.0',
      content_scripts: [
        {
          matches: ['http://127.0.0.1/*'],
          js: ['content.js'],
          run_at: 'document_idle'
        }
      ]
    })
  )
  fs.writeFileSync(
    path.join(extensionDir, 'content.js'),
    "document.documentElement.setAttribute('data-pola-ext', 'on');"
  )
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    const profileId = (await view()).profiles[0].id
    const loaded = await invokeFromPage(page, 'extensions.loadUnpacked', { directory: extensionDir })
    expect((loaded as { ok: boolean }).ok).toBe(true)
    await waitFor(async () => {
      const state = await view()
      return state.extensions.some(
        (extension) => extension.name === 'Pola Test Extension' && extension.profiles[profileId] === 'on'
      )
    }, 10000)
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].runtime.loaded)
    })
    const tabId = (await view()).activeTabId as string
    await waitFor(async () => (await execInTab(app, tabId, "document.documentElement.getAttribute('data-pola-ext')")) === 'on', 10000)

    const extensionId = (await view()).extensions.find((extension) => extension.name === 'Pola Test Extension')?.id
    expect(extensionId).toBeTruthy()
    await invokeFromPage(page, 'extensions.remove', { extensionId })
    await waitFor(async () => {
      const state = await view()
      return state.extensions.every((extension) => extension.id !== extensionId)
    })
    expect(fs.existsSync(path.join(extensionDir, 'manifest.json'))).toBe(true)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
    fs.rmSync(extensionDir, { recursive: true, force: true })
  }
})

test('extensions: on in every profile, off per profile, removed everywhere', async () => {
  const extensionDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-ext-all-'))
  fs.writeFileSync(
    path.join(extensionDir, 'manifest.json'),
    JSON.stringify({
      manifest_version: 3,
      name: 'Pola Profiles Extension',
      version: '1.0.0'
    })
  )
  const launched = await launchApp()
  try {
    const { page, view } = launched
    const profileA = (await view()).profiles[0].id
    await invokeFromPage(page, 'profiles.create', { name: 'Work' })
    await waitFor(async () => (await view()).profiles.length === 2)
    const profileB = (await view()).profiles.find((profile) => profile.id !== profileA)?.id
    expect(profileB).toBeTruthy()

    const loaded = await invokeFromPage(page, 'extensions.loadUnpacked', { directory: extensionDir })
    expect((loaded as { ok: boolean }).ok).toBe(true)
    await waitFor(async () => {
      const state = await view()
      const item = state.extensions.find((extension) => extension.name === 'Pola Profiles Extension')
      return Boolean(item && item.profiles[profileA] === 'on' && item.profiles[profileB as string] === 'on')
    }, 10000)
    const extensionId = (await view()).extensions.find((extension) => extension.name === 'Pola Profiles Extension')?.id
    expect(extensionId).toBeTruthy()

    await invokeFromPage(page, 'extensions.setEnabled', { extensionId, profileId: profileB, enabled: false })
    await waitFor(async () => {
      const state = await view()
      const item = state.extensions.find((extension) => extension.id === extensionId)
      return Boolean(item && item.profiles[profileA] === 'on' && item.profiles[profileB as string] === 'off')
    }, 10000)

    await invokeFromPage(page, 'profiles.create', { name: 'Third' })
    await waitFor(async () => (await view()).profiles.length === 3)
    const profileC = (await view()).profiles.find(
      (profile) => profile.id !== profileA && profile.id !== profileB
    )?.id
    expect(profileC).toBeTruthy()
    await waitFor(async () => {
      const state = await view()
      const item = state.extensions.find((extension) => extension.id === extensionId)
      return Boolean(item && item.profiles[profileC as string] === 'on')
    }, 10000)

    await invokeFromPage(page, 'extensions.setEnabled', { extensionId, profileId: profileB, enabled: true })
    await waitFor(async () => {
      const state = await view()
      const item = state.extensions.find((extension) => extension.id === extensionId)
      return Boolean(item && item.profiles[profileB as string] === 'on')
    }, 10000)

    await invokeFromPage(page, 'profiles.delete', { profileId: profileC })
    await waitFor(async () => (await view()).profiles.length === 2)
    await waitFor(async () => {
      const state = await view()
      const item = state.extensions.find((extension) => extension.id === extensionId)
      return Boolean(item && !Object.keys(item.profiles).includes(profileC as string))
    })

    await invokeFromPage(page, 'extensions.remove', { extensionId })
    await waitFor(async () => (await view()).extensions.length === 0, 10000)
    expect(fs.existsSync(path.join(extensionDir, 'manifest.json'))).toBe(true)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    fs.rmSync(extensionDir, { recursive: true, force: true })
  }
})

test('extensions: MV3 service worker can use the browser namespace', async () => {
  test.skip(process.platform !== 'darwin', 'Electron does not apply service-worker preloads on Linux')
  const extensionDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-ext-sw-'))
  fs.writeFileSync(
    path.join(extensionDir, 'manifest.json'),
    JSON.stringify({
      manifest_version: 3,
      name: 'Pola Service Worker Extension',
      version: '1.0.0',
      background: { service_worker: 'sw.js' }
    })
  )
  fs.writeFileSync(
    path.join(extensionDir, 'sw.js'),
    `browser.commands.onCommand.addListener(() => {})
browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message && message.what === 'ping') {
    sendResponse({ pong: true, aliased: browser === chrome, hasCommands: Boolean(browser.commands && browser.commands.onCommand) })
  }
})`
  )
  fs.writeFileSync(path.join(extensionDir, 'popup.html'), '<!doctype html><html><body>popup</body></html>')
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    const profileId = (await view()).profiles[0].id
    const loaded = await invokeFromPage(page, 'extensions.loadUnpacked', { directory: extensionDir })
    expect((loaded as { ok: boolean }).ok).toBe(true)
    await waitFor(async () => {
      const state = await view()
      return state.extensions.some(
        (extension) => extension.name === 'Pola Service Worker Extension' && extension.profiles[profileId] === 'on'
      )
    }, 10000)
    const extensionId = (await view()).extensions.find((extension) => extension.name === 'Pola Service Worker Extension')?.id
    expect(extensionId).toBeTruthy()
    await invokeFromPage(page, 'tabs.create', { url: `chrome-extension://${extensionId}/popup.html` })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].runtime.loaded && current.tabs[id].record.url.endsWith('/popup.html'))
    }, 10000)
    const tabId = (await view()).activeTabId as string
    await waitFor(async () => {
      const result = (await execInTab(
        app,
        tabId,
        `new Promise((resolve) => {
          const timer = setTimeout(() => resolve({ timeout: true }), 1000)
          chrome.runtime.sendMessage({ what: 'ping' }, (response) => {
            clearTimeout(timer)
            resolve({ response: response ?? null, error: chrome.runtime.lastError?.message ?? null })
          })
        })`
      )) as { response?: { pong?: boolean; aliased?: boolean; hasCommands?: boolean } | null; timeout?: boolean }
      return result?.response?.pong === true && result.response.aliased === true && result.response.hasCommands === true
    }, 10000)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    fs.rmSync(extensionDir, { recursive: true, force: true })
  }
})

test('extensions: a page closing itself removes its tab', async () => {
  const extensionDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-ext-selfclose-'))
  fs.writeFileSync(
    path.join(extensionDir, 'manifest.json'),
    JSON.stringify({
      manifest_version: 3,
      name: 'Pola Self Closing Extension',
      version: '1.0.0',
      permissions: ['tabs'],
      options_ui: { page: 'options.html', open_in_tab: true }
    })
  )
  fs.writeFileSync(
    path.join(extensionDir, 'options.html'),
    '<!doctype html><html><body>options<script src="close.js"></script></body></html>'
  )
  fs.writeFileSync(path.join(extensionDir, 'close.js'), 'window.close()')
  const launched = await launchApp()
  try {
    const { page, view } = launched
    const profileId = (await view()).profiles[0].id
    const loaded = await invokeFromPage(page, 'extensions.loadUnpacked', { directory: extensionDir })
    expect((loaded as { ok: boolean }).ok).toBe(true)
    await waitFor(async () => {
      const state = await view()
      return state.extensions.some(
        (extension) =>
          extension.name === 'Pola Self Closing Extension' && extension.profiles[profileId] === 'on'
      )
    }, 10000)
    const extensionId = (await view()).extensions.find(
      (extension) => extension.name === 'Pola Self Closing Extension'
    )?.id
    expect(extensionId).toBeTruthy()
    await invokeFromPage(page, 'tabs.create', { url: `chrome-extension://${extensionId}/options.html` })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].record.url.endsWith('/options.html'))
    }, 10000)
    await waitFor(async () => Object.keys((await view()).tabs).length === 0, 10000)
    const state = await view()
    expect(state.activeTabId).toBe(null)
    expect(Object.keys(state.placements)).toHaveLength(0)
    await expect(page.locator('[data-testid="tab-row"]')).toHaveCount(0)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    fs.rmSync(extensionDir, { recursive: true, force: true })
  }
})

test('extensions: DNR rules block requests while profile identity headers stay active', async () => {
  const requests: string[] = []
  const received: http.IncomingHttpHeaders[] = []
  const server = http.createServer((req, res) => {
    requests.push(req.url ?? '')
    received.push(req.headers)
    if (req.url === '/blocked.js') {
      res.writeHead(200, { 'content-type': 'application/javascript' })
      res.end("window.__blockedLoaded = true;")
      return
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(`<!doctype html><html><body><script src="/blocked.js" onload="window.__outcome = 'load'" onerror="window.__outcome = 'error'"></script></body></html>`)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
  const port = (server.address() as { port: number }).port
  const extensionDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-ext-dnr-'))
  fs.writeFileSync(
    path.join(extensionDir, 'manifest.json'),
    JSON.stringify({
      manifest_version: 3,
      name: 'Pola DNR Extension',
      version: '1.0.0',
      permissions: ['declarativeNetRequest'],
      host_permissions: ['<all_urls>'],
      background: { service_worker: 'sw.js' },
      declarative_net_request: {
        rule_resources: [{ id: 'ruleset_1', enabled: true, path: 'rules.json' }]
      }
    })
  )
  fs.writeFileSync(
    path.join(extensionDir, 'sw.js'),
    "chrome.declarativeNetRequest.updateEnabledRulesets({ enableRulesetIds: ['ruleset_1'] }).catch(() => undefined)"
  )
  fs.writeFileSync(
    path.join(extensionDir, 'rules.json'),
    JSON.stringify([
      {
        id: 1,
        priority: 1,
        action: { type: 'block' },
        condition: { urlFilter: 'blocked.js', resourceTypes: ['script', 'xmlhttprequest', 'main_frame'] }
      }
    ])
  )
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    const profileId = (await view()).profiles[0].id
    const loaded = await invokeFromPage(page, 'extensions.loadUnpacked', { directory: extensionDir })
    expect((loaded as { ok: boolean }).ok).toBe(true)
    await waitFor(async () => {
      const state = await view()
      return state.extensions.some(
        (extension) => extension.name === 'Pola DNR Extension' && extension.profiles[profileId] === 'on'
      )
    }, 10000)
    const extensionId = (await view()).extensions.find((extension) => extension.name === 'Pola DNR Extension')?.id
    expect(extensionId).toBeTruthy()
    expect((await view()).extensions.some((extension) => extension.name === 'Pola Chrome Identity')).toBe(false)

    await invokeFromPage(page, 'tabs.create', { url: `chrome-extension://${extensionId}/manifest.json` })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].runtime.loaded)
    })
    const extensionTab = (await view()).activeTabId as string
    await waitFor(async () => {
      const enabled = await execInTab(app, extensionTab, 'chrome.declarativeNetRequest.getEnabledRulesets()')
      return Array.isArray(enabled) && enabled.includes('ruleset_1')
    }, 10000)

    await invokeFromPage(page, 'tabs.create', { url: `http://127.0.0.1:${port}/` })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].runtime.loaded && current.tabs[id].record.url.endsWith(`${port}/`))
    })
    const tabId = (await view()).activeTabId as string
    await waitFor(async () => (await execInTab(app, tabId, 'window.__outcome')) === 'error', 10000)
    expect(await execInTab(app, tabId, 'Boolean(window.__blockedLoaded)')).toBe(false)
    expect(requests).not.toContain('/blocked.js')
    const documentHeaders = received.find((headers) => headers['sec-fetch-dest'] === 'document')
    expect(documentHeaders).toBeDefined()
    expect(documentHeaders?.['sec-ch-ua']).toContain('Google Chrome')
    expect(documentHeaders?.['sec-ch-ua']).not.toContain('Electron')
    const platform = await execInTab(app, tabId, 'navigator.userAgentData.platform')
    expect(documentHeaders?.['sec-ch-ua-platform']).toBe(`"${String(platform)}"`)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await new Promise<void>((resolve) => server.close(() => resolve()))
    fs.rmSync(extensionDir, { recursive: true, force: true })
  }
})

test('spaces, folders, essentials and clearing unpinned tabs', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view } = launched
    const firstSpace = (await view()).spaces[0].id
    const created = await invokeFromPage(page, 'spaces.create', { name: 'Work' })
    expect((created as { ok: boolean }).ok).toBe(true)
    await waitFor(async () => (await view()).spaces.length === 2)
    const secondSpace = (await view()).spaces[1].id
    expect((await view()).activeSpaceId).toBe(secondSpace)

    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const current = await view()
      return Object.keys(current.tabs).length === 1 && current.activeTabId !== null
    })
    const tabId = (await view()).activeTabId as string
    await invokeFromPage(page, 'spaces.createFolder', { spaceId: secondSpace, name: 'Study', tabId })
    await waitFor(async () => {
      const current = await view()
      const folder = current.folders.find((item) => item.name === 'Study')
      return Boolean(folder && current.placements[tabId]?.kind === 'pinned' && current.placements[tabId]?.folderId === folder.id)
    })

    await invokeFromPage(page, 'tabs.makeEssential', { tabId })
    await waitFor(async () => (await view()).placements[tabId]?.kind === 'essential')
    expect((await view()).placements[tabId].spaceId).toBeNull()

    await invokeFromPage(page, 'spaces.activate', { spaceId: firstSpace })
    await waitFor(async () => (await view()).activeSpaceId === firstSpace)
    await expect(page.locator('[data-testid="essential-tile"]')).toHaveCount(1)
    await invokeFromPage(page, 'spaces.activate', { spaceId: secondSpace })
    await waitFor(async () => (await view()).activeSpaceId === secondSpace)
    await expect(page.locator('[data-testid="essential-tile"]')).toHaveCount(1)

    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page2` })
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/another` })
    await waitFor(async () => Object.keys((await view()).tabs).length === 3)
    await invokeFromPage(page, 'spaces.cleanRegular', { spaceId: secondSpace })
    await waitFor(async () => {
      const current = await view()
      const regular = Object.values(current.placements).filter((placement) => placement.kind === 'regular')
      return regular.length === 0 && Object.keys(current.tabs).length === 1
    })
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('folders are inactive when no tab in their subtree is loaded', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view } = launched
    const spaceId = (await view()).spaces[0].id
    const created = await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    const tabId = (created as { ok: boolean; result: string }).result
    await waitFor(async () => (await view()).tabs[tabId]?.runtime.loaded === true)
    const outerCreated = await invokeFromPage(page, 'spaces.createFolder', { spaceId, name: 'Outer' })
    const outerId = (outerCreated as { ok: boolean; result: string }).result
    const innerCreated = await invokeFromPage(page, 'spaces.createFolder', { spaceId, name: 'Inner', tabId, parentId: outerId })
    const innerId = (innerCreated as { ok: boolean; result: string }).result
    const emptyCreated = await invokeFromPage(page, 'spaces.createFolder', { spaceId, name: 'Empty' })
    const emptyId = (emptyCreated as { ok: boolean; result: string }).result
    await waitFor(async () => (await view()).folders.length === 3)
    const header = (folderId: string) => page.locator(`[data-folder-id="${folderId}"] > [data-testid="folder-header"]`)
    await waitFor(async () => (await header(outerId).getAttribute('data-inactive')) === 'false')
    await waitFor(async () => (await header(innerId).getAttribute('data-inactive')) === 'false')
    await waitFor(async () => (await header(emptyId).getAttribute('data-inactive')) === 'true')

    await invokeFromPage(page, 'tabs.unload', { tabId })
    await waitFor(async () => (await view()).tabs[tabId].runtime.loaded === false)
    await waitFor(async () => (await header(outerId).getAttribute('data-inactive')) === 'true')
    await waitFor(async () => (await header(innerId).getAttribute('data-inactive')) === 'true')

    await invokeFromPage(page, 'tabs.activate', { tabId })
    await waitFor(async () => (await view()).tabs[tabId].runtime.loaded === true)
    await waitFor(async () => (await header(outerId).getAttribute('data-inactive')) === 'false')
    await waitFor(async () => (await header(innerId).getAttribute('data-inactive')) === 'false')
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('aligns tabs with sibling folders and indents one level per depth', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view } = launched
    const spaceId = (await view()).spaces[0].id
    const createTab = async (path: string): Promise<string> => {
      const created = await invokeFromPage(page, 'tabs.create', { url: `${server.url}${path}` })
      return (created as { ok: boolean; result: string }).result
    }
    const innerTab = await createTab('/page1')
    const outerTab = await createTab('/page2')
    const outerCreated = await invokeFromPage(page, 'spaces.createFolder', { spaceId, name: 'Outer', tabId: outerTab })
    const outerId = (outerCreated as { ok: boolean; result: string }).result
    const innerCreated = await invokeFromPage(page, 'spaces.createFolder', {
      spaceId,
      name: 'Inner',
      tabId: innerTab,
      parentId: outerId
    })
    const innerId = (innerCreated as { ok: boolean; result: string }).result
    await waitFor(async () => (await view()).folders.length === 2)

    const iconX = async (selector: string): Promise<number> => {
      const box = await page.locator(selector).first().boundingBox()
      if (!box) {
        throw new Error('Missing box for ' + selector)
      }
      return box.x
    }
    const innerIcon = `[data-folder-id="${innerId}"] > [data-testid="folder-header"] .folder-icon`
    const outerRow = `[data-folder-id="${outerId}"] > .folder-body > .folder-body-inner > .folder-children > [data-testid="tab-row"] .tab-favicon`
    const nestedRow = `[data-folder-id="${innerId}"] [data-testid="tab-row"] .tab-favicon`
    const sameLevelX = await iconX(innerIcon)
    await waitFor(async () => (await page.locator(outerRow).count()) > 0)
    expect(await iconX(outerRow)).toBeCloseTo(sameLevelX, 0)
    await waitFor(async () => (await page.locator(nestedRow).count()) > 0)
    expect(await iconX(nestedRow)).toBeCloseTo(sameLevelX + 20, 0)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('clears drop highlight after moving a regular tab to pinned', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view } = launched
    const pinnedCreated = await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    const pinnedId = (pinnedCreated as { ok: boolean; result: string }).result
    await invokeFromPage(page, 'tabs.pinToggle', { tabId: pinnedId })
    const regularCreated = await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page2` })
    const regularId = (regularCreated as { ok: boolean; result: string }).result
    await waitFor(async () => {
      const current = await view()
      return current.placements[pinnedId]?.kind === 'pinned' && current.placements[regularId]?.kind === 'regular'
    })
    await waitFor(async () => (await page.locator('.regular-list [data-testid="tab-row"]').count()) === 1)

    await page.evaluate(() => {
      const regularRow = document.querySelector('.regular-list [data-testid="tab-row"]')
      const regularList = document.querySelector('.regular-list')
      const pinnedRow = document.querySelector('.pinned-section [data-testid="tab-row"]')
      if (!regularRow || !regularList || !pinnedRow) {
        throw new Error('Missing drag nodes')
      }
      const data = new DataTransfer()
      regularRow.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: data }))
      regularList.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: data }))
      pinnedRow.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: data }))
      pinnedRow.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }))
      regularRow.dispatchEvent(new DragEvent('dragend', { bubbles: true, cancelable: true, dataTransfer: data }))
    })

    await waitFor(async () => (await view()).placements[regularId]?.kind === 'pinned')
    await expect(page.locator('.drop-section')).toHaveCount(0)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('reorders folders by drag and context menu', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view } = launched
    const spaceId = (await view()).spaces[0].id
    const seeds = [
      { name: 'Alpha', path: '/page1' },
      { name: 'Beta', path: '/page2' },
      { name: 'Gamma', path: '/another' }
    ]
    for (const seed of seeds) {
      const created = await invokeFromPage(page, 'tabs.create', { url: `${server.url}${seed.path}` })
      const tabId = (created as { ok: boolean; result: string }).result
      await invokeFromPage(page, 'spaces.createFolder', { spaceId, name: seed.name, tabId })
    }
    await waitFor(async () => (await view()).folders.length === 3)
    const folderNames = async (): Promise<string[]> => {
      const current = await view()
      return current.folders
        .filter((folder) => folder.spaceId === spaceId)
        .sort((a, b) => a.order - b.order)
        .map((folder) => folder.name)
    }
    const folderOrders = async (): Promise<number[]> => {
      const current = await view()
      return current.folders
        .filter((folder) => folder.spaceId === spaceId)
        .sort((a, b) => a.order - b.order)
        .map((folder) => folder.order)
    }
    const domFolderNames = async (): Promise<string[]> => {
      return page.locator('[data-testid="folder"] .folder-name').allTextContents()
    }
    expect(await folderNames()).toEqual(['Alpha', 'Beta', 'Gamma'])
    await waitFor(async () => (await domFolderNames()).join(',') === 'Alpha,Beta,Gamma')

    const folders = (await view()).folders
    const alpha = folders.find((folder) => folder.name === 'Alpha')
    const gamma = folders.find((folder) => folder.name === 'Gamma')
    if (!alpha || !gamma) {
      throw new Error('Folders not created')
    }

    const moved = await invokeFromPage(page, 'spaces.moveFolder', { folderId: gamma.id, beforeFolderId: alpha.id })
    expect((moved as { ok: boolean; result: boolean }).ok).toBe(true)
    expect((moved as { ok: boolean; result: boolean }).result).toBe(true)
    await waitFor(async () => (await folderNames()).join(',') === 'Gamma,Alpha,Beta')
    await waitFor(async () => (await domFolderNames()).join(',') === 'Gamma,Alpha,Beta')

    const source = page.locator('[data-testid="folder"]').nth(1).locator('[data-testid="folder-header"]')
    const target = page.locator('[data-testid="folder"]').nth(0)
    await source.dragTo(target, { targetPosition: { x: 20, y: 4 } })
    await waitFor(async () => (await folderNames()).join(',') === 'Alpha,Gamma,Beta')
    await waitFor(async () => (await domFolderNames()).join(',') === 'Alpha,Gamma,Beta')

    await page.evaluate(() => {
      const header = document.querySelectorAll('[data-testid="folder-header"]')[0]
      const list = document.querySelector('.regular-list')
      if (!header || !list) {
        throw new Error('Missing drag nodes')
      }
      const data = new DataTransfer()
      header.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: data }))
      list.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: data }))
      list.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }))
      header.dispatchEvent(new DragEvent('dragend', { bubbles: true, cancelable: true, dataTransfer: data }))
    })
    expect(await folderNames()).toEqual(['Alpha', 'Gamma', 'Beta'])
    expect(await folderOrders()).toEqual([0, 1, 2])

    const currentFolders = (await view()).folders
    const middle = currentFolders.find((folder) => folder.name === 'Gamma')
    if (!middle) {
      throw new Error('Middle folder missing')
    }
    await invokeFromPage(page, 'spaces.deleteFolder', { folderId: middle.id })
    await waitFor(async () => (await folderNames()).join(',') === 'Alpha,Beta')
    // The tab lifted out of Gamma takes root order 1, so Beta keeps order 2.
    expect(await folderOrders()).toEqual([0, 2])
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('nests folders by drag and context menu path', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view } = launched
    const spaceId = (await view()).spaces[0].id
    const seeds = [
      { name: 'Alpha', path: '/page1' },
      { name: 'Beta', path: '/page2' },
      { name: 'Gamma', path: '/another' }
    ]
    const tabIds: Record<string, string> = {}
    for (const seed of seeds) {
      const created = await invokeFromPage(page, 'tabs.create', { url: `${server.url}${seed.path}` })
      const tabId = (created as { ok: boolean; result: string }).result
      tabIds[seed.name] = tabId
      await invokeFromPage(page, 'spaces.createFolder', { spaceId, name: seed.name, tabId })
    }
    await waitFor(async () => (await view()).folders.length === 3)
    const folders = (await view()).folders
    const alpha = folders.find((folder) => folder.name === 'Alpha')
    const beta = folders.find((folder) => folder.name === 'Beta')
    const gamma = folders.find((folder) => folder.name === 'Gamma')
    if (!alpha || !beta || !gamma) {
      throw new Error('Folders not created')
    }
    await waitFor(async () => {
      const current = await view()
      return Object.values(tabIds).every((tabId) => {
        const runtime = current.tabs[tabId]?.runtime
        return Boolean(runtime && runtime.navigationEndedAt !== null && !runtime.navigating && !runtime.loading)
      })
    })
    const headerLocator = (folderId: string) =>
      page.locator(`[data-folder-id="${folderId}"] > [data-testid="folder-header"]`)
    const dragFolder = async (sourceId: string, targetId: string) => {
      await expect(headerLocator(sourceId)).toBeVisible()
      await expect(headerLocator(targetId)).toBeVisible()
      const source = await headerLocator(sourceId).boundingBox()
      const target = await headerLocator(targetId).boundingBox()
      if (!source || !target) {
        throw new Error('Folder headers not visible')
      }
      await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2)
      await page.mouse.down()
      await page.mouse.move(target.x + 20, target.y + 14, { steps: 5 })
      await page.mouse.up()
    }

    await dragFolder(beta.id, alpha.id)
    await waitFor(async () => {
      const current = await view()
      return current.folders.find((folder) => folder.id === beta.id)?.parentId === alpha.id
    })
    await waitFor(async () => (await page.locator(`[data-folder-id="${alpha.id}"] [data-folder-id="${beta.id}"]`).count()) === 1)
    const alphaBox = await headerLocator(alpha.id).boundingBox()
    const betaBox = await headerLocator(beta.id).boundingBox()
    expect(alphaBox).not.toBeNull()
    expect(betaBox).not.toBeNull()
    if (alphaBox && betaBox) {
      expect(betaBox.x).toBeGreaterThan(alphaBox.x)
    }

    await dragFolder(gamma.id, beta.id)
    await waitFor(async () => {
      const current = await view()
      return current.folders.find((folder) => folder.id === gamma.id)?.parentId === beta.id
    })
    await waitFor(async () => (await page.locator(`[data-folder-id="${beta.id}"] [data-folder-id="${gamma.id}"]`).count()) === 1)

    await dragFolder(alpha.id, gamma.id)
    await page.waitForTimeout(300)
    const afterRefused = await view()
    expect(afterRefused.folders.find((folder) => folder.id === alpha.id)?.parentId).toBeNull()
    expect(afterRefused.folders.find((folder) => folder.id === gamma.id)?.parentId).toBe(beta.id)

    const moved = await invokeFromPage(page, 'spaces.moveFolder', {
      folderId: gamma.id,
      parentId: null,
      beforeFolderId: null
    })
    expect((moved as { ok: boolean; result: boolean }).ok).toBe(true)
    expect((moved as { ok: boolean; result: boolean }).result).toBe(true)
    await waitFor(async () => {
      const current = await view()
      return current.folders.find((folder) => folder.id === gamma.id)?.parentId === null
    })

    await invokeFromPage(page, 'tabs.activate', { tabId: tabIds.Beta })
    await waitFor(async () => (await view()).activeTabId === tabIds.Beta)
    await invokeFromPage(page, 'spaces.toggleFolder', { folderId: alpha.id })
    await waitFor(async () => {
      const current = await view()
      return current.folders.find((folder) => folder.id === alpha.id)?.collapsed === true
    })
    await waitFor(async () => (await page.locator(`[data-folder-id="${alpha.id}"] [data-testid="tab-row"]`).count()) === 1)
    await waitFor(async () => (await page.locator(`[data-folder-id="${beta.id}"]`).count()) === 0)

    await invokeFromPage(page, 'spaces.deleteFolder', { folderId: alpha.id })
    await waitFor(async () => {
      const current = await view()
      const gone = current.folders.every((folder) => folder.id !== alpha.id)
      const lifted = current.folders.find((folder) => folder.id === beta.id)
      return gone && Boolean(lifted) && lifted?.parentId === null
    })
    const afterDelete = await view()
    const rootFolders = afterDelete.folders
      .filter((folder) => folder.spaceId === spaceId && folder.parentId === null)
      .sort((left, right) => left.order - right.order)
    expect(rootFolders.map((folder) => folder.name)).toEqual(['Beta', 'Gamma'])
    // The tab lifted out of Alpha takes root order 1, so Gamma keeps order 2.
    expect(rootFolders.map((folder) => folder.order)).toEqual([0, 2])
    const alphaPlacement = afterDelete.placements[tabIds.Alpha]
    expect(alphaPlacement.kind).toBe('pinned')
    expect(alphaPlacement.folderId).toBeNull()
    expect(afterDelete.placements[tabIds.Beta].folderId).toBe(beta.id)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('drops tabs among folder rows with one measured indicator', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view } = launched
    const spaceId = (await view()).spaces[0].id
    const createdOne = await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    const firstTab = (createdOne as { ok: boolean; result: string }).result
    const createdFolder = await invokeFromPage(page, 'spaces.createFolder', {
      spaceId,
      name: 'Work',
      tabId: firstTab
    })
    const workId = (createdFolder as { ok: boolean; result: string }).result
    const createdTwo = await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page2` })
    const secondTab = (createdTwo as { ok: boolean; result: string }).result
    await invokeFromPage(page, 'tabs.moveTab', {
      tabId: secondTab,
      kind: 'pinned',
      spaceId,
      folderId: workId,
      beforeTabId: null
    })
    const createdThree = await invokeFromPage(page, 'tabs.create', { url: `${server.url}/another` })
    const movingTab = (createdThree as { ok: boolean; result: string }).result
    await waitFor(async () => {
      const current = await view()
      return (
        current.placements[secondTab]?.folderId === workId &&
        current.placements[movingTab]?.kind === 'regular'
      )
    })
    await invokeFromPage(page, 'tabs.activate', { tabId: firstTab })
    await invokeFromPage(page, 'spaces.toggleFolder', { folderId: workId })
    await waitFor(async () => {
      const current = await view()
      return current.folders.find((folder) => folder.id === workId)?.collapsed === true
    })
    await waitFor(async () => (await page.locator('.pinned-section [data-testid="tab-row"]').count()) === 1)

    await page.evaluate((activeId) => {
      const activeRow = document.querySelector(`.pinned-section [data-line-id="${activeId}"]`)
      const regularRow = document.querySelector('.regular-list [data-testid="tab-row"]')
      if (!activeRow || !regularRow) {
        throw new Error('Missing drag nodes')
      }
      const rect = activeRow.getBoundingClientRect()
      const data = new DataTransfer()
      regularRow.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: data }))
      const y = rect.top + rect.height * 0.8
      activeRow.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: data, clientY: y }))
      activeRow.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data, clientY: y }))
      regularRow.dispatchEvent(new DragEvent('dragend', { bubbles: true, cancelable: true, dataTransfer: data }))
    }, firstTab)
    await waitFor(async () => {
      const current = await view()
      const ordered = Object.entries(current.placements)
        .filter(([, placement]) => placement.kind === 'pinned' && placement.folderId === workId)
        .sort((left, right) => left[1].order - right[1].order)
        .map(([tabId]) => tabId)
      return ordered.join(',') === [firstTab, movingTab, secondTab].join(',')
    })

    await page.evaluate((draggedId) => {
      const draggedRow = document.querySelector(`.pinned-section [data-line-id="${draggedId}"]`)
      const section = document.querySelector('.pinned-section')
      if (!draggedRow || !section) {
        throw new Error('Missing drag nodes')
      }
      const rect = section.getBoundingClientRect()
      const data = new DataTransfer()
      draggedRow.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: data }))
      const y = rect.bottom + 1
      section.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: data, clientY: y }))
      section.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data, clientY: y }))
      draggedRow.dispatchEvent(new DragEvent('dragend', { bubbles: true, cancelable: true, dataTransfer: data }))
    }, firstTab)
    await waitFor(async () => {
      const current = await view()
      return current.placements[firstTab]?.folderId === null && current.placements[firstTab]?.kind === 'pinned'
    })

    await page.evaluate((draggedId) => {
      const draggedRow = document.querySelector(`.pinned-section [data-line-id="${draggedId}"]`)
      const folderHeader = document.querySelector('.pinned-section [data-line-kind="folder"]')
      const regularList = document.querySelector('.regular-list')
      if (!draggedRow || !folderHeader || !regularList) {
        throw new Error('Missing drag nodes')
      }
      const rect = folderHeader.getBoundingClientRect()
      const data = new DataTransfer()
      draggedRow.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: data }))
      folderHeader.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: data, clientY: rect.top + rect.height * 0.7 }))
      regularList.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: data, clientY: 0 }))
      draggedRow.dispatchEvent(new DragEvent('dragend', { bubbles: true, cancelable: true, dataTransfer: data }))
    }, firstTab)
    await expect(page.locator('.pinned-section .drop-before, .pinned-section .drop-after, .pinned-section .drop-into')).toHaveCount(0)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('default browser: settings row and incoming web links', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'shell.openSettings')
    const settingsPage = await waitForWindow(app, '/settings/index.html')
    await expect(settingsPage.getByRole('button', { name: 'General' })).toHaveClass(/active/)
    await expect(settingsPage.getByText('Available only in the installed app.')).toBeVisible()
    await expect(settingsPage.getByRole('button', { name: 'Make default' })).toBeDisabled()

    const before = Object.keys((await view()).tabs).length
    await app.evaluate(({ app: electronApp }, url) => {
      electronApp.emit('open-url', { preventDefault() {} }, url)
    }, `${server.url}/incoming`)
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].record.url.includes('/incoming'))
    })
    expect(Object.keys((await view()).tabs).length).toBe(before + 1)

    await app.evaluate(({ app: electronApp }, url) => {
      electronApp.emit('open-url', { preventDefault() {} }, url)
    }, 'mailto:person@example.com')
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(Object.keys((await view()).tabs).length).toBe(before + 1)

    const localFile = path.join(os.tmpdir(), `pola-e2e-local-${Date.now()}.html`)
    fs.writeFileSync(localFile, '<!doctype html><title>Local report</title><h1>Local report</h1>')
    try {
      await app.evaluate(({ app: electronApp }, filePath) => {
        electronApp.emit('open-file', { preventDefault() {} }, filePath)
      }, localFile)
      await waitFor(async () => {
        const current = await view()
        const id = current.activeTabId
        return Boolean(id && current.tabs[id].record.url === pathToFileURL(localFile).href && current.tabs[id].runtime.loaded)
      })
      expect(Object.keys((await view()).tabs).length).toBe(before + 2)
      const fileTabId = (await view()).activeTabId as string
      expect(await execInTab(app, fileTabId, 'document.title')).toBe('Local report')
    } finally {
      fs.rmSync(localFile, { force: true })
    }
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('sidebar: hide and show, persisted, full-width tab', async () => {
  const server = await startServer()
  const first = await launchApp()
  const userDataDir = first.userDataDir
  try {
    const { page, view, app } = first
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].runtime.loaded)
    })
    expect((await view()).sidebarShown).toBe(true)
    await expect(page.locator('.sidebar')).toBeVisible()

    const result = await invokeFromPage(page, 'shell.toggleSidebar')
    expect((result as { ok: boolean }).ok).toBe(true)
    await waitFor(async () => {
      const current = await view()
      return current.settings.sidebarVisible === false && current.sidebarShown === false
    })
    await expect(page.locator('.sidebar')).toHaveCount(0)
    await expect(page.locator('.sidebar-resizer')).toHaveCount(0)
    await waitFor(async () => {
      const bounds = await app.evaluate(({ BrowserWindow }) => {
        const win = BrowserWindow.getAllWindows().find((item) =>
          item.webContents.getURL().includes('/sidebar/index.html')
        )
        if (!win) {
          throw new Error('sidebar window not found')
        }
        const children = win.contentView.children as Electron.WebContentsView[]
        const tab = children.find((child) => child.webContents && child.webContents.getURL().includes('/page1'))
        if (!tab) {
          return null
        }
        return { width: win.getContentBounds().width, tab: tab.getBounds() }
      })
      return Boolean(bounds && bounds.tab.x === 0 && bounds.tab.width === bounds.width)
    })
  } finally {
    await first.app.close()
  }
  try {
    const statePath = path.join(userDataDir, 'state.json')
    const stored = JSON.parse(fs.readFileSync(statePath, 'utf8')) as { slices: { settings: { v: number; data: { sidebarVisible: boolean } } } }
    expect(stored.slices.settings.v).toBe(7)
    expect(stored.slices.settings.data.sidebarVisible).toBe(false)

    const second = await launchApp({ userDataDir })
    try {
      const { view, app, page } = second
      await waitFor(async () => {
        const current = await view()
        return current.settings.sidebarVisible === false && current.sidebarShown === false
      })
      await expect(page.locator('.sidebar')).toHaveCount(0)
      await pressKey(app, { keyCode: 'S', modifiers: ['control', 'meta'] })
      await waitFor(async () => {
        const current = await view()
        return current.settings.sidebarVisible === true && current.sidebarShown === true
      })
      await expect(page.locator('.sidebar')).toBeVisible()
      await expect(page.locator('.sidebar-resizer')).toHaveCount(1)
    } finally {
      await second.app.close()
    }
  } finally {
    await cleanupUserData(userDataDir)
    await server.close()
  }
})

test('sidebar: edge peek reveals hidden sidebar and ⌃⌘S pins it', async () => {
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    const edgeViewState = () =>
      app.evaluate(({ BrowserWindow }) => {
        const win = BrowserWindow.getAllWindows().find((item) =>
          item.webContents.getURL().includes('/sidebar/index.html')
        )
        if (!win) {
          throw new Error('sidebar window not found')
        }
        const children = win.contentView.children as Electron.WebContentsView[]
        const child = children.find((item) => item.webContents && item.webContents.getURL().includes('/sidebaredge/index.html'))
        if (!child) {
          return null
        }
        return { visible: child.getVisible(), bounds: child.getBounds(), height: win.getContentBounds().height }
      })

    await invokeFromPage(page, 'shell.toggleSidebar')
    await waitFor(async () => (await view()).settings.sidebarVisible === false)
    await waitFor(async () => {
      const edge = await edgeViewState()
      return Boolean(edge && edge.visible && edge.bounds.x === 0 && edge.bounds.y === 0 && edge.bounds.width === 6 && edge.bounds.height === edge.height)
    })

    const results = await page.evaluate(async () => {
      const peek = await window.pola.invoke('shell.peekSidebar', {})
      const toggle = await window.pola.invoke('shell.toggleSidebar')
      return { peek, toggle }
    })
    expect((results.peek as { ok: boolean }).ok).toBe(true)
    expect((results.peek as { result: boolean }).result).toBe(true)
    expect((results.toggle as { ok: boolean }).ok).toBe(true)
    await waitFor(async () => {
      const current = await view()
      return current.settings.sidebarVisible === true && current.sidebarPeek === false && current.sidebarShown === true
    })
    await expect(page.locator('.sidebar')).toBeVisible()
    await waitFor(async () => {
      const edge = await edgeViewState()
      return Boolean(edge && !edge.visible)
    })

    const peekWhileShown = await invokeFromPage(page, 'shell.peekSidebar', {})
    expect((peekWhileShown as { ok: boolean }).ok).toBe(true)
    expect((peekWhileShown as { result: boolean }).result).toBe(false)

    await invokeFromPage(page, 'shell.toggleSidebar')
    await waitFor(async () => {
      const current = await view()
      return current.settings.sidebarVisible === false && current.sidebarShown === false
    })
    await waitFor(async () => {
      const edge = await edgeViewState()
      return Boolean(edge && edge.visible)
    })
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
  }
})

test('sidebar motion: open, close, rapid toggle, panel and peek settle cleanly', async () => {
  const server = await startServer()
  const launched = await launchApp({ motion: true })
  try {
    const { page, view } = launched
    const midFlight = await page.evaluate(async () => {
      const close = await window.pola.invoke('shell.toggleSidebar')
      const deadline = performance.now() + 1000
      let animating = false
      let closing = false
      while (performance.now() < deadline) {
        const root = document.querySelector('.app-root')
        animating = root?.hasAttribute('data-sidebar-animating') ?? false
        closing = root?.hasAttribute('data-sidebar-closing') ?? false
        if (animating && closing) {
          break
        }
        await new Promise((resolve) => requestAnimationFrame(resolve))
      }
      const reopen = await window.pola.invoke('shell.toggleSidebar')
      return { close, reopen, animating, closing }
    })
    expect((midFlight.close as { ok: boolean }).ok).toBe(true)
    expect((midFlight.reopen as { ok: boolean }).ok).toBe(true)
    expect(midFlight.animating).toBe(true)
    expect(midFlight.closing).toBe(true)
    await waitFor(async () => {
      const current = await view()
      return current.settings.sidebarVisible === true && current.sidebarShown === true && current.sidebarAnimating === false
    })
    await expect(page.locator('.sidebar')).toBeVisible()
    await expect(page.locator('.sidebar-resizer')).toHaveCount(1)

    await invokeFromPage(page, 'shell.toggleSidebar')
    await waitFor(async () => {
      const current = await view()
      return current.settings.sidebarVisible === false && current.sidebarShown === false && current.sidebarAnimating === false
    })
    await expect(page.locator('.sidebar')).toHaveCount(0)

    const reopening = await page.evaluate(async () => {
      const result = await window.pola.invoke('shell.toggleSidebar')
      await new Promise((resolve) => setTimeout(resolve, 60))
      const root = document.querySelector('.app-root')
      const animating = root?.hasAttribute('data-sidebar-animating') ?? false
      const closing = root?.hasAttribute('data-sidebar-closing') ?? false
      return { result, animating, closing }
    })
    expect((reopening.result as { ok: boolean }).ok).toBe(true)
    expect(reopening.animating).toBe(true)
    expect(reopening.closing).toBe(false)
    await waitFor(async () => {
      const current = await view()
      return current.sidebarShown === true && current.sidebarAnimating === false
    })

    await invokeFromPage(page, 'sidePanel.setConfig', { url: `${server.url}/page1`, profileId: null })
    const panelOpen = await page.evaluate(async () => {
      const result = await window.pola.invoke('sidePanel.toggle')
      await new Promise((resolve) => setTimeout(resolve, 60))
      const root = document.querySelector('.app-root')
      const animating = root?.hasAttribute('data-panel-animating') ?? false
      const closing = root?.hasAttribute('data-panel-closing') ?? false
      const slots = document.querySelectorAll('.panel-header-slot').length
      return { result, animating, closing, slots }
    })
    expect((panelOpen.result as { ok: boolean }).ok).toBe(true)
    expect(panelOpen.animating).toBe(true)
    expect(panelOpen.closing).toBe(false)
    expect(panelOpen.slots).toBe(1)
    await waitFor(async () => {
      const current = await view()
      return current.panel.open === true && current.panelAnimating === false
    })
    await expect(page.locator('.panel-header')).toBeVisible()

    await invokeFromPage(page, 'sidePanel.close')
    await waitFor(async () => {
      const current = await view()
      return current.panel.open === false && current.panelAnimating === false
    })
    await expect(page.locator('.panel-header-slot')).toHaveCount(0)

    await invokeFromPage(page, 'shell.toggleSidebar')
    await waitFor(async () => {
      const current = await view()
      return current.settings.sidebarVisible === false && current.sidebarShown === false && current.sidebarAnimating === false
    })

    const peekPin = await page.evaluate(async () => {
      const peek = await window.pola.invoke('shell.peekSidebar', {})
      await new Promise((resolve) => setTimeout(resolve, 60))
      const toggle = await window.pola.invoke('shell.toggleSidebar')
      return { peek, toggle }
    })
    expect((peekPin.peek as { result: boolean }).result).toBe(true)
    expect((peekPin.toggle as { ok: boolean }).ok).toBe(true)
    await waitFor(async () => {
      const current = await view()
      return current.settings.sidebarVisible === true && current.sidebarPeek === false && current.sidebarAnimating === false && current.sidebarShown === true
    })
    await expect(page.locator('.sidebar')).toBeVisible()
    await expect(page.locator('.sidebar-resizer')).toHaveCount(1)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('extensions: native messaging framing, UTF-8 and service worker keepalive', async () => {
  test.setTimeout(90000)
  const server = await startServer()
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-native-user-'))
  const extensionDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-native-ext-'))
  const hostLog = path.join(userDataDir, 'native-host.log')
  const extensionId = 'nlldcccnagghonddogjlaepahhfdckgm'
  const hostJs = path.join(userDataDir, 'native-host.js')
  const hostSh = path.join(userDataDir, 'native-host.sh')
  fs.mkdirSync(path.join(userDataDir, 'NativeMessagingHosts'), { recursive: true })
  fs.writeFileSync(
    hostJs,
    `const fs = require('node:fs')
const log = ${JSON.stringify(hostLog)}
fs.appendFileSync(log, 'launch ' + process.pid + '\\n')
let buffer = Buffer.alloc(0)
function frame(obj) {
  const payload = Buffer.from(JSON.stringify(obj), 'utf8')
  const out = Buffer.alloc(4 + payload.length)
  out.writeUInt32LE(payload.length, 0)
  payload.copy(out, 4)
  return out
}
function respond(msg) {
  const first = frame({ type: 'echo', text: msg.text })
  const second = frame({ type: 'second', text: 'città-àèìòù' })
  const both = Buffer.concat([first, second])
  process.stdout.write(both.subarray(0, 2))
  setTimeout(() => process.stdout.write(both.subarray(2, 7)), 10)
  setTimeout(() => process.stdout.write(both.subarray(7)), 20)
}
process.stdin.on('data', (chunk) => {
  buffer = Buffer.concat([buffer, chunk])
  while (buffer.length >= 4) {
    const length = buffer.readUInt32LE(0)
    if (buffer.length < 4 + length) return
    const raw = buffer.subarray(4, 4 + length).toString('utf8')
    buffer = buffer.subarray(4 + length)
    let message = null
    try { message = JSON.parse(raw) } catch {}
    if (message) respond(message)
  }
})
function stop() {
  fs.appendFileSync(log, 'exit ' + process.pid + '\\n')
  process.exit(0)
}
process.on('SIGTERM', stop)
process.on('SIGINT', stop)
`
  )
  fs.writeFileSync(hostSh, `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(hostJs)} "$@"\n`)
  fs.chmodSync(hostSh, 0o755)
  fs.writeFileSync(
    path.join(userDataDir, 'NativeMessagingHosts', 'com.pola.test.json'),
    JSON.stringify({
      name: 'com.pola.test',
      description: 'Pola native messaging test host',
      path: hostSh,
      type: 'stdio',
      allowed_origins: [`chrome-extension://${extensionId}/`]
    })
  )
  fs.writeFileSync(
    path.join(extensionDir, 'manifest.json'),
    JSON.stringify({
      manifest_version: 3,
      name: 'Pola Native Test',
      version: '1.0.0',
      key: 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA2vFMj7UNHM/prKcYlbyRxKJ+bQ+hjkkEpjf9SGzEl8+jU0s+HVRkc0h0pMdaZWzRS18GqjF4HasBVJ6GE5ZR5dEZYq0J7n/TjbYGh+AusBg/4esOxemiP6YIZlVoE6NquTC4emQVozd3hDQft9kdcKlRIHIP38er7gikDgbe+zM8s2S3oCt04yXbVmyvm4h7bSFdFta4xIceSdcngVezgEXpdVvOdSWaq9bvwwsnF6Ivhg0iHebQfL2dy4g4Tkt0Tr7uW5vw0Vcjz9knjoRmWpRWlagDfgrkQELsfLSJ7Rf4IlrKtg7Rmi/p18dupoA5rPqKi4h6ZFv4NLqFaTgRPQIDAQAB',
      permissions: ['nativeMessaging'],
      background: { service_worker: 'background.js' },
      content_scripts: [{ matches: ['http://127.0.0.1/*'], js: ['content.js'], run_at: 'document_idle' }]
    })
  )
  fs.writeFileSync(
    path.join(extensionDir, 'background.js'),
    `let received = []
const port = chrome.runtime.connectNative('com.pola.test')
function broadcast() {
  chrome.tabs.query({}, (tabs) => {
    for (const tab of tabs) {
      try {
        chrome.tabs.sendMessage(tab.id, { type: 'native-state', received }, () => void chrome.runtime.lastError)
      } catch {}
    }
  })
}
port.onMessage.addListener((message) => {
  received.push(message)
  broadcast()
})
port.onDisconnect.addListener(() => {})
port.postMessage({ test: 'echo', text: 'città' })
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message && message.type === 'native-ping') {
    sendResponse({ received })
  }
})
`
  )
  fs.writeFileSync(
    path.join(extensionDir, 'content.js'),
    `function setNativeState(received) {
  document.documentElement.setAttribute('data-native-state', JSON.stringify(received))
}
chrome.runtime.onMessage.addListener((message) => {
  if (message && message.type === 'native-state') setNativeState(message.received)
})
chrome.runtime.sendMessage({ type: 'native-ping' }, (response) => {
  if (response && Array.isArray(response.received)) setNativeState(response.received)
})
`
  )
  const launched = await launchApp({ userDataDir })
  try {
    const { page, view, app } = launched
    const profileId = (await view()).profiles[0].id
    const loaded = await invokeFromPage(page, 'extensions.loadUnpacked', { directory: extensionDir })
    expect((loaded as { ok: boolean }).ok).toBe(true)
    await waitFor(async () => {
      const state = await view()
      return state.extensions.some(
        (extension) => extension.name === 'Pola Native Test' && extension.profiles[profileId] === 'on'
      )
    }, 10000)
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].runtime.loaded)
    })
    const firstTab = (await view()).activeTabId as string
    await waitFor(async () => {
      const raw = await execInTab(app, firstTab, "document.documentElement.getAttribute('data-native-state')")
      if (typeof raw !== 'string') return false
      const parsed = JSON.parse(raw) as { type?: string; text?: string }[]
      return (
        parsed.some((item) => item.type === 'echo' && item.text === 'città') &&
        parsed.some((item) => item.type === 'second' && item.text === 'città-àèìòù')
      )
    }, 10000)
    const launches = () => fs.readFileSync(hostLog, 'utf8').split('\n').filter((line) => line.startsWith('launch ')).length
    expect(launches()).toBe(1)

    await new Promise((resolve) => setTimeout(resolve, 35000))
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page2` })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && id !== firstTab && current.tabs[id].runtime.loaded)
    })
    const secondTab = (await view()).activeTabId as string
    await waitFor(async () => {
      const raw = await execInTab(app, secondTab, "document.documentElement.getAttribute('data-native-state')")
      if (typeof raw !== 'string') return false
      return (JSON.parse(raw) as unknown[]).length === 2
    }, 10000)
    await new Promise((resolve) => setTimeout(resolve, 1000))
    expect(launches()).toBe(1)

    await invokeFromPage(page, 'extensions.remove', { extensionId, confirm: false })
    await waitFor(async () => {
      try {
        return fs.readFileSync(hostLog, 'utf8').includes('exit ')
      } catch {
        return false
      }
    }, 5000)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
    fs.rmSync(extensionDir, { recursive: true, force: true })
  }
})

test('extensions: native messaging immediate host exit handles EPIPE without crashing', async () => {
  test.setTimeout(45000)
  const server = await startServer()
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-native-epipe-user-'))
  const extensionDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-native-epipe-ext-'))
  const extensionId = 'nlldcccnagghonddogjlaepahhfdckgm'
  const hostSh = path.join(userDataDir, 'crash-host.sh')
  fs.mkdirSync(path.join(userDataDir, 'NativeMessagingHosts'), { recursive: true })
  fs.writeFileSync(hostSh, '#!/bin/sh\nexit 137\n')
  fs.chmodSync(hostSh, 0o755)
  fs.writeFileSync(
    path.join(userDataDir, 'NativeMessagingHosts', 'com.pola.epipe.json'),
    JSON.stringify({
      name: 'com.pola.epipe',
      description: 'Pola native messaging EPIPE test host',
      path: hostSh,
      type: 'stdio',
      allowed_origins: [`chrome-extension://${extensionId}/`]
    })
  )
  fs.writeFileSync(
    path.join(extensionDir, 'manifest.json'),
    JSON.stringify({
      manifest_version: 3,
      name: 'Pola Native EPIPE Test',
      version: '1.0.0',
      key: 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA2vFMj7UNHM/prKcYlbyRxKJ+bQ+hjkkEpjf9SGzEl8+jU0s+HVRkc0h0pMdaZWzRS18GqjF4HasBVJ6GE5ZR5dEZYq0J7n/TjbYGh+AusBg/4esOxemiP6YIZlVoE6NquTC4emQVozd3hDQft9kdcKlRIHIP38er7gikDgbe+zM8s2S3oCt04yXbVmyvm4h7bSFdFta4xIceSdcngVezgEXpdVvOdSWaq9bvwwsnF6Ivhg0iHebQfL2dy4g4Tkt0Tr7uW5vw0Vcjz9knjoRmWpRWlagDfgrkQELsfLSJ7Rf4IlrKtg7Rmi/p18dupoA5rPqKi4h6ZFv4NLqFaTgRPQIDAQAB',
      permissions: ['nativeMessaging'],
      background: { service_worker: 'background.js' },
      content_scripts: [{ matches: ['http://127.0.0.1/*'], js: ['content.js'], run_at: 'document_idle' }]
    })
  )
  fs.writeFileSync(
    path.join(extensionDir, 'background.js'),
    `let status = { disconnected: false, lastError: '' }
const port = chrome.runtime.connectNative('com.pola.epipe')
function broadcast() {
  chrome.tabs.query({}, (tabs) => {
    for (const tab of tabs) {
      try {
        chrome.tabs.sendMessage(tab.id, { type: 'epipe-state', status }, () => void chrome.runtime.lastError)
      } catch {}
    }
  })
}
port.onDisconnect.addListener(() => {
  status = { disconnected: true, lastError: chrome.runtime.lastError?.message || '' }
  broadcast()
})
const largePayload = 'x'.repeat(131072)
port.postMessage({ seq: 1, payload: largePayload })
port.postMessage({ seq: 2, payload: largePayload })
setTimeout(() => {
  try {
    port.postMessage({ seq: 3, payload: 'late' })
  } catch {}
}, 50)
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message && message.type === 'epipe-ping') {
    sendResponse({ status })
  }
})
`
  )
  fs.writeFileSync(
    path.join(extensionDir, 'content.js'),
    `function setStatus(status) {
  document.documentElement.setAttribute('data-epipe-state', JSON.stringify(status))
}
chrome.runtime.onMessage.addListener((message) => {
  if (message && message.type === 'epipe-state') setStatus(message.status)
})
chrome.runtime.sendMessage({ type: 'epipe-ping' }, (response) => {
  if (response && response.status) setStatus(response.status)
})
`
  )
  const launched = await launchApp({ userDataDir })
  try {
    const { page, view, app } = launched
    const profileId = (await view()).profiles[0].id
    const loaded = await invokeFromPage(page, 'extensions.loadUnpacked', { directory: extensionDir })
    expect((loaded as { ok: boolean }).ok).toBe(true)
    await waitFor(async () => {
      const state = await view()
      return state.extensions.some(
        (extension) => extension.name === 'Pola Native EPIPE Test' && extension.profiles[profileId] === 'on'
      )
    }, 10000)
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].runtime.loaded)
    })
    const tabId = (await view()).activeTabId as string
    await waitFor(async () => {
      const raw = await execInTab(app, tabId, "document.documentElement.getAttribute('data-epipe-state')")
      if (typeof raw !== 'string') return false
      const parsed = JSON.parse(raw) as { disconnected?: boolean; lastError?: string }
      return parsed.disconnected === true && parsed.lastError === 'Native host has exited.'
    }, 10000)
    const stateAfter = await view()
    expect(stateAfter.ready).toBe(true)
    await invokeFromPage(page, 'extensions.remove', { extensionId, confirm: false })
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
    fs.rmSync(extensionDir, { recursive: true, force: true })
  }
})
