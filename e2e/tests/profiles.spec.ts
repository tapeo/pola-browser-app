import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test, expect } from '@playwright/test'
import { cleanupUserData, execInTab, invokeFromPage, launchApp, waitFor, waitForWindow } from '../harness/app'
import { startServer } from '../harness/server'

test('profiles: isolated environments and per-tab profile switching', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'profiles.create', { name: 'Work' })
    await waitFor(async () => (await view()).profiles.length === 2)
    const state = await view()
    const profileA = state.profiles[0].id
    const profileB = state.profiles[1].id

    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1?setcookie=A`, profileId: profileA })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].runtime.loaded && current.tabs[id].record.url.includes('setcookie=A'))
    })
    const tabA = (await view()).activeTabId as string
    await waitFor(async () => (await execInTab(app, tabA, 'document.cookie')) === 'profile=A')

    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1?setcookie=B`, profileId: profileB })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && id !== tabA && current.tabs[id].record.profileId === profileB && current.tabs[id].runtime.loaded)
    })
    const tabB = (await view()).activeTabId as string
    await waitFor(async () => (await execInTab(app, tabB, 'document.cookie')) === 'profile=B')
    expect(await execInTab(app, tabA, 'document.cookie')).toBe('profile=A')

    await invokeFromPage(page, 'tabs.activate', { tabId: tabA })
    await waitFor(async () => (await view()).activeTabId === tabA)
    expect(await execInTab(app, tabA, 'document.cookie')).toBe('profile=A')

    await execInTab(app, tabA, "location.href = '/page1'")
    await waitFor(async () => {
      const current = await view()
      return current.tabs[tabA].record.url.endsWith('/page1') && current.tabs[tabA].runtime.loading === false
    })
    await waitFor(async () => (await execInTab(app, tabA, 'document.cookie')) === 'profile=A')

    await invokeFromPage(page, 'tabs.openInProfile', { tabId: tabA, profileId: profileB })
    await waitFor(async () => {
      const current = await view()
      return current.tabs[tabA].record.profileId === profileB && current.tabs[tabA].runtime.loaded
    })
    await waitFor(async () => (await execInTab(app, tabA, 'document.cookie')) === 'profile=B', 15000)

    const blocked = await invokeFromPage(page, 'profiles.delete', { profileId: profileB })
    expect((blocked as { ok: boolean }).ok).toBe(false)
    expect(String((blocked as { error?: string }).error)).toContain('in use')
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('downloads: unique file name and progress', async () => {
  const server = await startServer()
  const launched = await launchApp()
  const downloadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-dl-'))
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'shell.updateSettings', { patch: { downloadDir, downloadPrompt: 'never' } })
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].runtime.loaded)
    })
    const tabId = (await view()).activeTabId as string
    await execInTab(app, tabId, "document.getElementById('download').click()")
    await waitFor(async () => {
      const current = await view()
      return current.downloads.length === 1 && current.downloads[0].state === 'completed'
    })
    const firstPath = path.join(downloadDir, 'test-download.bin')
    expect(fs.existsSync(firstPath)).toBe(true)
    expect(fs.statSync(firstPath).size).toBe(400000)

    await execInTab(app, tabId, "document.getElementById('download').click()")
    await waitFor(async () => {
      const current = await view()
      return current.downloads.length === 2 && current.downloads[0].state === 'completed'
    })
    expect(fs.existsSync(path.join(downloadDir, 'test-download (1).bin'))).toBe(true)
    await invokeFromPage(page, 'downloads.clear')
    await waitFor(async () => (await view()).downloads.length === 0)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
    fs.rmSync(downloadDir, { recursive: true, force: true })
  }
})

test('downloads: confirm, cancel and save as', async () => {
  const server = await startServer()
  const launched = await launchApp()
  const downloadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-dl-prompt-'))
  const chosenPath = path.join(downloadDir, 'chosen.bin')
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'shell.updateSettings', { patch: { downloadDir, downloadPrompt: 'confirm' } })
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].runtime.loaded)
    })
    const tabId = (await view()).activeTabId as string

    const setStub = async (stub: unknown) => {
      await app.evaluate((_electron, value) => {
        const hook = (globalThis as Record<string, unknown>).__polaE2E as { setDialogStub: (next: unknown) => void }
        hook.setDialogStub(value)
      }, stub)
    }
    const getCalls = async () => {
      return (await app.evaluate(() => {
        const hook = (globalThis as Record<string, unknown>).__polaE2E as { getDialogCalls: () => unknown[] }
        return hook.getDialogCalls()
      })) as { kind: string; message: string; detail: string; buttons: string[] }[]
    }

    await setStub({ message: 0 })
    await execInTab(app, tabId, "document.getElementById('download').click()")
    await waitFor(async () => {
      const current = await view()
      return current.downloads.length === 1 && current.downloads[0].state === 'completed'
    })
    const firstCalls = await getCalls()
    expect(firstCalls.length).toBe(1)
    expect(firstCalls[0].message).toBe('Download “test-download.bin”?')
    expect(firstCalls[0].detail).toContain('Saves to')
    expect(firstCalls[0].detail).toContain('390.6 KB')
    expect(firstCalls[0].buttons).toEqual(['Download', 'Cancel', 'Save As…'])
    expect(fs.existsSync(path.join(downloadDir, 'test-download.bin'))).toBe(true)

    await setStub({ message: 1 })
    await execInTab(app, tabId, "document.getElementById('download').click()")
    await new Promise((resolve) => setTimeout(resolve, 800))
    expect((await view()).downloads.length).toBe(1)
    expect(fs.readdirSync(downloadDir).sort()).toEqual(['test-download.bin'])

    await setStub({ message: 2, save: chosenPath })
    await execInTab(app, tabId, "document.getElementById('download').click()")
    await waitFor(async () => {
      const current = await view()
      return current.downloads.length === 2 && current.downloads[0].state === 'completed'
    })
    const saveAsCalls = await getCalls()
    expect(saveAsCalls.length).toBe(2)
    expect(saveAsCalls[0].detail).toContain('Saves to')
    expect(saveAsCalls[0].detail).toContain('as “test-download (1).bin”')
    expect(saveAsCalls[1].message).toBe('Choose where to save “test-download.bin”.')
    expect(fs.existsSync(chosenPath)).toBe(true)
    expect((await view()).downloads[0].path).toBe(chosenPath)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
    fs.rmSync(downloadDir, { recursive: true, force: true })
  }
})

test('downloads window: open, list, clear, single instance', async () => {
  const server = await startServer()
  const launched = await launchApp()
  const downloadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-dl-window-'))
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'shell.updateSettings', { patch: { downloadDir, downloadPrompt: 'never' } })
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].runtime.loaded)
    })
    const tabId = (await view()).activeTabId as string
    await execInTab(app, tabId, "document.getElementById('download').click()")
    await waitFor(async () => {
      const current = await view()
      return current.downloads.length === 1 && current.downloads[0].state === 'completed'
    })

    await invokeFromPage(page, 'downloads.togglePanel')
    const downloadsPage = await waitForWindow(app, '/downloads/index.html')
    expect(downloadsPage.url()).toContain('/downloads/')
    await expect(downloadsPage.locator('[data-testid="download-row"]')).toHaveCount(1)
    await expect(downloadsPage.locator('.download-name')).toHaveText('test-download.bin')
    await expect(downloadsPage.locator('.ui-section-header')).toHaveText('Today')
    await expect(downloadsPage.getByRole('button', { name: 'Clear list' })).toBeVisible()
    await expect(downloadsPage.locator('.downloads-footer-path')).toContainText('Saving to')

    const windowsBefore = app.windows().length
    await invokeFromPage(page, 'downloads.togglePanel')
    await new Promise((resolve) => setTimeout(resolve, 400))
    expect(app.windows().length).toBe(windowsBefore)

    await downloadsPage.getByRole('button', { name: 'Clear list' }).click()
    await waitFor(async () => (await view()).downloads.length === 0)
    await expect(downloadsPage.locator('.downloads-empty-title')).toHaveText('No downloads')
    await expect(downloadsPage.getByRole('button', { name: 'Clear list' })).toHaveCount(0)

    await expect(page.locator('.downloads-view')).toHaveCount(0)

    await downloadsPage.close()
    await waitFor(async () => !app.windows().some((item) => item.url().includes('/downloads/')))
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
    fs.rmSync(downloadDir, { recursive: true, force: true })
  }
})

test('side panel: toggle without reloading, home, and new tab from links', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    const panelToggle = page.getByRole('button', { name: 'Side panel', exact: true })
    await expect(panelToggle).not.toHaveClass(/active/)
    await panelToggle.click()
    await waitFor(async () => (await view()).panel.open === true)
    await expect(page.locator('.panel-header')).toBeVisible()
    await expect(panelToggle).toHaveClass(/active/)
    await panelToggle.click()
    await waitFor(async () => (await view()).panel.open === false)
    await expect(page.locator('.panel-header')).toHaveCount(0)
    await expect(panelToggle).not.toHaveClass(/active/)
    await invokeFromPage(page, 'sidePanel.setConfig', { url: `${server.url}/another`, profileId: null })
    await invokeFromPage(page, 'sidePanel.toggle')
    await waitFor(async () => (await view()).panel.open === true)
    await waitFor(async () => {
      const info = await app.evaluate(({ BrowserWindow }) => {
        const win = BrowserWindow.getAllWindows().find((item) =>
          item.webContents.getURL().includes('/sidebar/index.html')
        )
        if (!win) {
          throw new Error('sidebar window not found')
        }
        const children = win.contentView.children as Electron.WebContentsView[]
        const found = children.find((child) => child.webContents && child.webContents.getURL().includes('/another'))
        return found ? { id: found.webContents.id, url: found.webContents.getURL() } : null
      })
      return info !== null
    })
    const panelInfo = await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find((item) =>
        item.webContents.getURL().includes('/sidebar/index.html')
      )
      if (!win) {
        throw new Error('sidebar window not found')
      }
      const children = win.contentView.children as Electron.WebContentsView[]
      const found = children.find((child) => child.webContents && child.webContents.getURL().includes('/another')) as Electron.WebContentsView
      return { id: found.webContents.id, bounds: found.getBounds() }
    })
    const state = await view()
    expect(panelInfo.bounds.width).toBe(state.panel.width)

    await invokeFromPage(page, 'sidePanel.toggle')
    await waitFor(async () => (await view()).panel.open === false)
    await invokeFromPage(page, 'sidePanel.toggle')
    await waitFor(async () => (await view()).panel.open === true)
    const same = await app.evaluate(({ BrowserWindow }, expectedId) => {
      const win = BrowserWindow.getAllWindows().find((item) =>
        item.webContents.getURL().includes('/sidebar/index.html')
      )
      if (!win) {
        throw new Error('sidebar window not found')
      }
      const children = win.contentView.children as Electron.WebContentsView[]
      return children.some((child) => child.webContents && child.webContents.id === expectedId)
    }, panelInfo.id)
    expect(same).toBe(true)

    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find((item) =>
        item.webContents.getURL().includes('/sidebar/index.html')
      )
      if (!win) {
        throw new Error('sidebar window not found')
      }
      const children = win.contentView.children as Electron.WebContentsView[]
      const found = children.find((child) => child.webContents && child.webContents.getURL().includes('/another'))
      void found?.webContents.executeJavaScript("location.href = '/page1'")
    })
    await new Promise((resolve) => setTimeout(resolve, 600))
    await invokeFromPage(page, 'sidePanel.home')
    await waitFor(async () => {
      const url = await app.evaluate(({ BrowserWindow }) => {
        const win = BrowserWindow.getAllWindows().find((item) =>
          item.webContents.getURL().includes('/sidebar/index.html')
        )
        if (!win) {
          throw new Error('sidebar window not found')
        }
        const children = win.contentView.children as Electron.WebContentsView[]
        const found = children.find((child) => child.webContents && child.webContents.id !== win.webContents.id && child.webContents.getURL().includes('/another'))
        return found ? found.webContents.getURL() : ''
      })
      return url.includes('/another')
    })

    await app.evaluate(({ BrowserWindow }, target) => {
      const win = BrowserWindow.getAllWindows().find((item) =>
        item.webContents.getURL().includes('/sidebar/index.html')
      )
      if (!win) {
        throw new Error('sidebar window not found')
      }
      const children = win.contentView.children as Electron.WebContentsView[]
      const found = children.find((child) => child.webContents && child.webContents.getURL().includes('/another'))
      void found?.webContents.executeJavaScript(`(window.open('${target}'), 1)`)
    }, `${server.url}/page2`)
    await waitFor(async () => {
      const current = await view()
      return Object.values(current.tabs).some((tab) => tab.record.url.endsWith('/page2'))
    })
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('side panel: resizer spans the full height and drags below the header', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { app, page, view } = launched
    await invokeFromPage(page, 'sidePanel.setConfig', { url: `${server.url}/page1`, profileId: null })
    await invokeFromPage(page, 'sidePanel.toggle')
    await waitFor(async () => (await view()).panel.open === true)
    await waitFor(async () => {
      return app.evaluate(({ webContents }) => {
        return webContents.getAllWebContents().some((contents) => contents.getURL().includes('/panelresizer/index.html'))
      })
    })
    await waitFor(async () =>
      app.evaluate(async ({ webContents }) => {
        const contents = webContents.getAllWebContents().find((item) => item.getURL().includes('/panelresizer/index.html'))
        if (!contents) {
          return false
        }
        return contents.executeJavaScript("Boolean(document.querySelector('.panel-resizer'))")
      })
    )
    const initial = await view()
    const geometry = await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find((item) =>
        item.webContents.getURL().includes('/sidebar/index.html')
      )
      if (!win) {
        throw new Error('sidebar window not found')
      }
      const content = win.getContentBounds()
      const children = win.contentView.children as Electron.WebContentsView[]
      const resizer = children.find((child) => child.webContents && child.webContents.getURL().includes('/panelresizer/index.html'))
      if (!resizer) {
        return null
      }
      return { x: content.x, y: content.y, width: content.width, height: content.height, bounds: resizer.getBounds() }
    })
    expect(geometry).not.toBeNull()
    if (!geometry) {
      return
    }
    expect(geometry.bounds.x).toBe(geometry.width - initial.panel.width - 1)
    expect(geometry.bounds.width).toBe(6)
    expect(geometry.bounds.height).toBe(geometry.height)

    const dragY = Math.floor(geometry.height / 2)
    const startGlobalX = geometry.x + geometry.bounds.x + 2
    const startGlobalY = geometry.y + dragY
    await app.evaluate(
      ({ webContents }, payload) => {
        const contents = webContents.getAllWebContents().find((item) => item.getURL().includes('/panelresizer/index.html'))
        if (!contents) {
          throw new Error('resizer not found')
        }
        contents.sendInputEvent({
          type: 'mouseDown',
          x: 2,
          y: payload.dragY,
          globalX: payload.startGlobalX,
          globalY: payload.startGlobalY,
          button: 'left',
          clickCount: 1
        })
      },
      { dragY, startGlobalX, startGlobalY }
    )
    await waitFor(async () => {
      return app.evaluate(({ BrowserWindow }) => {
        const win = BrowserWindow.getAllWindows().find((item) =>
          item.webContents.getURL().includes('/sidebar/index.html')
        )
        if (!win) {
          throw new Error('sidebar window not found')
        }
        const children = win.contentView.children as Electron.WebContentsView[]
        const resizer = children.find((child) => child.webContents && child.webContents.getURL().includes('/panelresizer/index.html'))
        return Boolean(resizer && resizer.getBounds().width === win.getContentBounds().width)
      })
    })

    const delta = 120
    const moveGlobalX = startGlobalX - delta
    const moveX = moveGlobalX - geometry.x
    const sendResizerMove = () =>
      app.evaluate(
        ({ webContents }, payload) => {
          const contents = webContents.getAllWebContents().find((item) => item.getURL().includes('/panelresizer/index.html'))
          if (!contents) {
            throw new Error('resizer not found')
          }
          contents.sendInputEvent({
            type: 'mouseMove',
            x: payload.moveX,
            y: payload.dragY,
            globalX: payload.moveGlobalX,
            globalY: payload.startGlobalY,
            button: 'left'
          })
        },
        { dragY, moveGlobalX, moveX, startGlobalY }
      )
    await waitFor(async () => {
      await sendResizerMove()
      return (await view()).panel.width === initial.panel.width + delta
    })

    await app.evaluate(
      ({ webContents }, payload) => {
        const contents = webContents.getAllWebContents().find((item) => item.getURL().includes('/panelresizer/index.html'))
        if (!contents) {
          throw new Error('resizer not found')
        }
        contents.sendInputEvent({
          type: 'mouseUp',
          x: payload.moveX,
          y: payload.dragY,
          globalX: payload.moveGlobalX,
          globalY: payload.startGlobalY,
          button: 'left',
          clickCount: 1
        })
      },
      { dragY, moveGlobalX, moveX, startGlobalY }
    )
    await waitFor(async () => {
      return app.evaluate(({ BrowserWindow }) => {
        const win = BrowserWindow.getAllWindows().find((item) =>
          item.webContents.getURL().includes('/sidebar/index.html')
        )
        if (!win) {
          throw new Error('sidebar window not found')
        }
        const children = win.contentView.children as Electron.WebContentsView[]
        const resizer = children.find((child) => child.webContents && child.webContents.getURL().includes('/panelresizer/index.html'))
        return Boolean(resizer && resizer.getBounds().width === 6)
      })
    })
    const finalState = await view()
    const finalBounds = await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find((item) =>
        item.webContents.getURL().includes('/sidebar/index.html')
      )
      if (!win) {
        throw new Error('sidebar window not found')
      }
      const children = win.contentView.children as Electron.WebContentsView[]
      const resizer = children.find((child) => child.webContents && child.webContents.getURL().includes('/panelresizer/index.html'))
      if (!resizer) {
        return null
      }
      return resizer.getBounds()
    })
    expect(finalBounds).not.toBeNull()
    if (finalBounds) {
      expect(finalBounds.x).toBe(geometry.width - finalState.panel.width - 1)
      expect(finalBounds.height).toBe(geometry.height)
    }
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('side panel: show a temporary tab in the panel and return to the panel page', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view } = launched
    await invokeFromPage(page, 'sidePanel.setConfig', { url: `${server.url}/another`, profileId: null })
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].runtime.loaded && current.tabs[id].record.url.includes('/page1'))
    })
    const firstTab = (await view()).activeTabId as string
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page2` })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && id !== firstTab && current.tabs[id].runtime.loaded && current.tabs[id].record.url.includes('/page2'))
    })
    const secondTab = (await view()).activeTabId as string

    await expect(page.locator('[data-testid="panel-tab-switch"]')).toHaveCount(0)
    await invokeFromPage(page, 'sidePanel.toggle')
    await waitFor(async () => (await view()).panel.open === true)
    await expect(page.locator('[data-testid="panel-tab-switch"]')).toHaveCount(0)
    const panelMenu = await invokeFromPage(page, 'tabs.panelMenu')
    expect((panelMenu as { ok: boolean }).ok).toBe(false)

    const docked = await invokeFromPage(page, 'tabs.showInPanel', { tabId: secondTab })
    expect((docked as { ok: boolean }).ok).toBe(true)
    await waitFor(async () => {
      const current = await view()
      return current.panelTabId === secondTab && current.activeTabId === firstTab
    })

    await invokeFromPage(page, 'sidePanel.home')
    await waitFor(async () => (await view()).panelTabId === null)

    await invokeFromPage(page, 'tabs.showInPanel', { tabId: secondTab })
    await waitFor(async () => (await view()).panelTabId === secondTab)
    await invokeFromPage(page, 'tabs.close', { tabId: secondTab })
    await waitFor(async () => (await view()).panelTabId === null)
    expect((await view()).tabs[secondTab]).toBeUndefined()

    await invokeFromPage(page, 'tabs.pinToggle', { tabId: firstTab })
    await waitFor(async () => (await view()).placements[firstTab].kind === 'pinned')
    const dockedPinned = await invokeFromPage(page, 'tabs.showInPanel', { tabId: firstTab })
    expect((dockedPinned as { ok: boolean }).ok).toBe(true)
    await waitFor(async () => (await view()).panelTabId === firstTab)
    await invokeFromPage(page, 'sidePanel.toggle')
    await waitFor(async () => {
      const current = await view()
      return current.panelTabId === firstTab && current.panel.open === false
    })
    await invokeFromPage(page, 'sidePanel.toggle')
    await waitFor(async () => {
      const current = await view()
      return current.panelTabId === firstTab && current.panel.open === true
    })
    await invokeFromPage(page, 'sidePanel.home')
    await waitFor(async () => (await view()).panelTabId === null)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test("changing a tab's profile: stays in the same space and folder, no new windows", async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'profiles.create', { name: 'Work' })
    await waitFor(async () => (await view()).profiles.length === 2)
    const state = await view()
    const profileA = state.profiles[0].id
    const profileB = state.profiles[1].id

    await invokeFromPage(page, 'spaces.create', { name: 'Projects' })
    await waitFor(async () => (await view()).spaces.length === 2)
    const spaceId = (await view()).activeSpaceId
    const created = await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1?setcookie=A`, profileId: profileA })
    expect((created as { ok: boolean }).ok).toBe(true)
    await waitFor(async () => {
      const current = await view()
      return current.activeTabId !== null && current.tabs[current.activeTabId].runtime.loaded
    })
    const tabId = (await view()).activeTabId as string
    await execInTab(app, tabId, "location.href = '/page1'")
    await waitFor(async () => (await execInTab(app, tabId, 'document.cookie')) === 'profile=A')
    await invokeFromPage(page, 'spaces.createFolder', { spaceId, name: 'Study', tabId })
    await waitFor(async () => {
      const current = await view()
      const folder = current.folders.find((item) => item.name === 'Study')
      return Boolean(folder && current.placements[tabId]?.kind === 'pinned' && current.placements[tabId]?.folderId === folder.id)
    })
    const placementBefore = JSON.stringify((await view()).placements[tabId])
    const windowsBefore = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)

    await expect(page.locator('[data-testid="profile-chip"]')).toBeVisible()
    await expect(page.locator('[data-testid="profile-chip"]')).toContainText('Personal')
    await invokeFromPage(page, 'tabs.openInProfile', { tabId, profileId: profileB })

    await waitFor(async () => {
      const current = await view()
      return current.tabs[tabId].record.profileId === profileB && current.tabs[tabId].runtime.loaded
    })

    const after = await view()
    expect(Object.keys(after.tabs).length).toBe(1)
    expect(after.activeTabId).toBe(tabId)
    expect(after.activeSpaceId).toBe(spaceId)
    expect(JSON.stringify(after.placements[tabId])).toBe(placementBefore)
    expect(after.placements[tabId].kind).toBe('pinned')
    expect(after.placements[tabId].folderId).not.toBeNull()
    const windowsAfter = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((win) => win.webContents.getURL()))
    expect(windowsAfter.length).toBe(windowsBefore)
    expect(windowsAfter.every((url) => url.includes('out/renderer/sidebar/index.html'))).toBe(true)
    await waitFor(async () => {
      const current = await view()
      return current.tabs[tabId].record.url.endsWith('/page1') && current.tabs[tabId].runtime.loading === false
    })
    await waitFor(async () => (await execInTab(app, tabId, 'document.cookie')) === '', 10000)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('profile emoji: choose on creation and edit from settings', async () => {
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    expect((await view()).profiles[0].emoji).toBe('🏠')

    const created = await invokeFromPage(page, 'profiles.create', { name: 'Work' })
    expect((created as { ok: boolean }).ok).toBe(true)
    await waitFor(async () => (await view()).profiles.length === 2)
    const workProfile = (await view()).profiles.find((profile) => profile.name === 'Work')
    expect(workProfile?.emoji).toBe('💼')

    const custom = await invokeFromPage(page, 'profiles.create', { name: 'Custom', emoji: '🎨' })
    expect((custom as { ok: boolean }).ok).toBe(true)
    await waitFor(async () => (await view()).profiles.length === 3)
    expect((await view()).profiles.find((profile) => profile.name === 'Custom')?.emoji).toBe('🎨')

    const invalid = await invokeFromPage(page, 'profiles.setEmoji', { profileId: workProfile?.id, emoji: 'ab' })
    expect((invalid as { ok: boolean }).ok).toBe(false)
    const valid = await invokeFromPage(page, 'profiles.setEmoji', { profileId: workProfile?.id, emoji: '🎮' })
    expect((valid as { ok: boolean }).ok).toBe(true)
    await waitFor(async () => (await view()).profiles.find((profile) => profile.id === workProfile?.id)?.emoji === '🎮')

    await invokeFromPage(page, 'shell.openSettings')
    const settingsPage = await waitForWindow(app, '/settings/index.html')
    await settingsPage.getByRole('button', { name: 'Profiles' }).click()

    const trigger = settingsPage.getByLabel('Profile emoji for Work')
    await trigger.click()
    const dialog = settingsPage.getByRole('dialog', { name: "Choose an emoji" })
    await expect(dialog).toBeVisible()
    await expect(settingsPage.getByRole('radio', { name: 'Games' })).toHaveAttribute('aria-checked', 'true')
    await settingsPage.getByRole('radio', { name: 'Games' }).press('ArrowRight')
    await settingsPage.getByRole('radio', { name: 'Shopping' }).press('Enter')
    await waitFor(async () => (await view()).profiles.find((profile) => profile.id === workProfile?.id)?.emoji === '🛒')
    await expect(trigger).toBeFocused()

    await trigger.click()
    await expect(dialog).toBeVisible()
    await settingsPage.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(trigger).toBeFocused()
    expect((await view()).profiles.find((profile) => profile.id === workProfile?.id)?.emoji).toBe('🛒')

    await settingsPage.getByLabel('New profile emoji').click()
    await settingsPage.getByRole('radio', { name: 'Cinema' }).click()
    await settingsPage.getByPlaceholder('Profile name').fill('Cinema')
    await settingsPage.getByRole('button', { name: 'Create' }).click()
    await waitFor(async () => (await view()).profiles.some((profile) => profile.name === 'Cinema'))
    expect((await view()).profiles.find((profile) => profile.name === 'Cinema')?.emoji).toBe('🍿')

    await trigger.click()
    const customInput = settingsPage.getByLabel('Custom emoji')
    await customInput.fill('🦊')
    await expect(dialog).toBeHidden()
    await waitFor(async () => (await view()).profiles.find((profile) => profile.id === workProfile?.id)?.emoji === '🦊')
    await expect(trigger).toBeFocused()

    await trigger.click()
    await expect(dialog).toBeVisible()
    await settingsPage.getByLabel('Custom emoji').fill('ab')
    await expect(settingsPage.getByText('Choose a single emoji.')).toBeVisible()
    await expect(dialog).toBeVisible()
    expect((await view()).profiles.find((profile) => profile.id === workProfile?.id)?.emoji).toBe('🦊')

    await settingsPage.getByLabel('Custom emoji').fill('')
    await app.evaluate(({ app }) => {
      const globals = globalThis as unknown as { __emojiPanelCalls: number }
      globals.__emojiPanelCalls = 0
      app.isEmojiPanelSupported = () => true
      app.showEmojiPanel = () => {
        globals.__emojiPanelCalls += 1
      }
    })
    await settingsPage.getByRole('button', { name: 'Show all emoji' }).click()
    await expect(settingsPage.getByLabel('Custom emoji')).toBeFocused()
    const panelCalls = await app.evaluate(() => (globalThis as unknown as { __emojiPanelCalls: number }).__emojiPanelCalls)
    expect(panelCalls).toBe(1)

    await settingsPage.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await trigger.click()
    await expect(settingsPage.getByRole('radio', { name: 'Home' })).toBeFocused()
    await settingsPage.keyboard.press('Tab')
    await expect(settingsPage.getByLabel('Custom emoji')).toBeFocused()
    await settingsPage.keyboard.press('Tab')
    await expect(settingsPage.getByRole('button', { name: 'Show all emoji' })).toBeFocused()
    await settingsPage.keyboard.press('Tab')
    await expect(settingsPage.getByRole('radio', { name: 'Home' })).toBeFocused()
    await expect(dialog).toBeVisible()
    await settingsPage.keyboard.press('Escape')

    await settingsPage.getByLabel('New profile emoji').click()
    await settingsPage.getByLabel('Custom emoji').fill('🐼')
    await settingsPage.getByPlaceholder('Profile name').fill('Fox')
    await settingsPage.getByRole('button', { name: 'Create' }).click()
    await waitFor(async () => (await view()).profiles.some((profile) => profile.name === 'Fox'))
    expect((await view()).profiles.find((profile) => profile.name === 'Fox')?.emoji).toBe('🐼')

    await app.evaluate(({ BrowserWindow }) => {
      for (const win of BrowserWindow.getAllWindows()) {
        if (win.getTitle() === 'Pola settings') {
          win.close()
        }
      }
    })
    await invokeFromPage(page, 'shell.openSettings')
    const reopened = await waitForWindow(app, '/settings/index.html')
    await reopened.getByRole('button', { name: 'Profiles' }).click()
    await expect(reopened.getByLabel('Profile emoji for Fox')).toContainText('🐼')
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
  }
})

test('profile chip: shows the emoji at rest and expands with the name on hover', async () => {
  const launched = await launchApp()
  try {
    const { page, view } = launched
    await invokeFromPage(page, 'tabs.create', { url: 'about:blank' })
    await waitFor(async () => {
      const state = await view()
      const id = state.activeTabId
      return Boolean(id && state.tabs[id])
    })
    const chip = page.locator('[data-testid="profile-chip"]')
    await expect(chip).toBeVisible()
    await expect(chip).toContainText('Personal')
    await expect(chip).toHaveAttribute('title', 'Profile Personal · Reopen this tab in another profile')
    await expect(chip).toHaveAttribute('aria-label', 'Profile Personal · Reopen this tab in another profile')

    const emojiOffset = async (): Promise<number> => {
      return chip.evaluate((node) => {
        const emoji = node.querySelector('.profile-emoji')
        if (!emoji) {
          return -1
        }
        return emoji.getBoundingClientRect().left - node.getBoundingClientRect().left
      })
    }

    const rest = await chip.boundingBox()
    expect(rest).not.toBeNull()
    expect(Math.abs(rest!.width - rest!.height)).toBeLessThanOrEqual(1)
    const restEmojiOffset = await emojiOffset()

    await chip.hover()
    await expect.poll(async () => {
      const box = await chip.boundingBox()
      return box ? box.width : 0
    }).toBeGreaterThan(rest!.width + 20)
    expect(await emojiOffset()).toBeCloseTo(restEmojiOffset, 1)

    await page.mouse.move(0, 0)
    await expect.poll(async () => {
      const box = await chip.boundingBox()
      return box ? box.width : 0
    }).toBeLessThanOrEqual(rest!.width + 1)
    expect(await emojiOffset()).toBeCloseTo(restEmojiOffset, 1)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
  }
})
