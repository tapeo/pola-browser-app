import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { expect, test } from '@playwright/test'
import type { ElectronApplication } from '@playwright/test'

import { cleanupUserData, execInTab, invokeFromPage, launchApp, waitFor, type LaunchedApp } from '../harness/app'
import { startServer } from '../harness/server'

const EXTENSION_NAME = 'Pola Preview Extension'

function writeExtension(): string {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-ext-preview-'))
  const manifest = {
    manifest_version: 3,
    name: EXTENSION_NAME,
    version: '1.0.0',
    permissions: ['tabs'],
    host_permissions: ['<all_urls>'],
    action: { default_title: EXTENSION_NAME },
    content_scripts: [{ matches: ['http://*/*'], js: ['content.js'], run_at: 'document_start' }]
  }
  fs.writeFileSync(path.join(directory, 'manifest.json'), JSON.stringify(manifest))
  fs.writeFileSync(path.join(directory, 'content.js'), "document.documentElement.setAttribute('data-pola-ext', 'on')")
  fs.writeFileSync(path.join(directory, 'panel.html'), '<!doctype html><html><body>panel</body></html>')
  return directory
}

async function createLoadedTab(launched: LaunchedApp, url: string): Promise<string> {
  const created = await invokeFromPage(launched.page, 'tabs.create', { url })
  const tabId = (created as { result: string }).result
  await waitFor(async () => {
    const state = await launched.view()
    return state.activeTabId === tabId && state.tabs[tabId]?.runtime.loaded === true
  })
  return tabId
}

async function webContentsIdOf(app: ElectronApplication, tabId: string): Promise<number | null> {
  return app.evaluate((_electron, id: string) => {
    const hook = (globalThis as Record<string, unknown>).__polaE2E as {
      getTabManager: () => { getWebContents: (tabId: string) => Electron.WebContents | null }
    }
    return hook.getTabManager().getWebContents(id)?.id ?? null
  }, tabId)
}

async function openPreview(launched: LaunchedApp, parentId: string): Promise<string> {
  await execInTab(launched.app, parentId, "document.getElementById('popup').click()", true)
  await waitFor(async () => {
    const state = await launched.view()
    const previewId = state.linkPreview.previewTabId
    return Boolean(previewId && state.tabs[previewId]?.runtime.loaded)
  })
  return (await launched.view()).linkPreview.previewTabId as string
}

async function commandClickLink(app: ElectronApplication, tabId: string): Promise<void> {
  await app.evaluate(async (_electron, id: string) => {
    const hook = (globalThis as Record<string, unknown>).__polaE2E as {
      getTabManager: () => { getWebContents: (tabId: string) => Electron.WebContents | null }
    }
    const contents = hook.getTabManager().getWebContents(id)
    if (!contents) {
      throw new Error('commandClickLink: tab not found')
    }
    await contents.executeJavaScript(`(() => {
      const link = document.createElement('a')
      link.href = '/page2'
      link.textContent = 'background'
      link.style.cssText = 'position:fixed;left:0;top:0;width:200px;height:80px;z-index:99'
      document.body.append(link)
    })()`)
    contents.focus()
    contents.debugger.attach('1.3')
    try {
      for (const type of ['mousePressed', 'mouseReleased']) {
        await contents.debugger.sendCommand('Input.dispatchMouseEvent', {
          type,
          x: 40,
          y: 30,
          button: 'left',
          clickCount: 1,
          modifiers: 4
        })
      }
    } finally {
      contents.debugger.detach()
    }
  }, tabId)
}

test('link preview: extensions run in the preview and always see the visible page as the active tab', async () => {
  const server = await startServer()
  const extensionDir = writeExtension()
  const launched = await launchApp()
  try {
    const { app, page, view } = launched
    const profileId = (await view()).profiles[0].id
    await invokeFromPage(page, 'extensions.loadUnpacked', { directory: extensionDir })
    await waitFor(async () => (await view()).extensions.some((item) => item.profiles[profileId] === 'on'))
    const extensionId = (await view()).extensions.find((item) => item.name === EXTENSION_NAME)?.id
    const panelId = await createLoadedTab(launched, `chrome-extension://${extensionId}/panel.html`)
    const parentId = await createLoadedTab(launched, `${server.url}/page1`)

    const expectActive = async (step: string, tabId: string): Promise<void> => {
      const expected = [await webContentsIdOf(app, tabId)]
      await expect
        .poll(
          () => execInTab(app, panelId, 'chrome.tabs.query({ active: true, currentWindow: true }).then((tabs) => tabs.map((tab) => tab.id))'),
          { message: step }
        )
        .toEqual(expected)
      expect((await view()).activeWebContentsId, step).toBe(expected[0])
    }

    await expectActive('parent', parentId)

    const firstPreview = await openPreview(launched, parentId)
    expect(await execInTab(app, firstPreview, "document.documentElement.getAttribute('data-pola-ext')")).toBe('on')
    await expectActive('open preview', firstPreview)

    const knownTabs = new Set(Object.keys((await view()).tabs))
    await commandClickLink(app, firstPreview)
    await waitFor(async () => Object.values((await view()).tabs).some((tab) => !knownTabs.has(tab.record.id) && tab.runtime.loaded))
    expect((await view()).linkPreview.previewTabId).toBe(firstPreview)
    await new Promise((resolve) => setTimeout(resolve, 500))
    await expectActive('background tab opened from the preview', firstPreview)

    await invokeFromPage(page, 'linkPreview.close')
    await expectActive('closed preview', parentId)

    const hiddenPreview = await openPreview(launched, parentId)
    const hiddenWebContentsId = await webContentsIdOf(app, hiddenPreview)
    await invokeFromPage(page, 'tabs.activate', { tabId: panelId })
    await expectActive('other tab', panelId)
    await execInTab(app, panelId, `chrome.tabs.update(${hiddenWebContentsId}, { active: true }).then(() => true)`)
    await waitFor(async () => (await view()).activeTabId === parentId)
    await expectActive('preview activated by the extension', hiddenPreview)

    await execInTab(app, panelId, `chrome.tabs.remove(${hiddenWebContentsId}).then(() => true)`)
    await waitFor(async () => (await view()).linkPreview.previewTabId === null)
    await expectActive('preview closed by the extension', parentId)

    await openPreview(launched, parentId)
    await invokeFromPage(page, 'linkPreview.openInPanel')
    await waitFor(async () => (await view()).panelTabId !== null)
    await expectActive('preview moved to the side panel', parentId)

    await openPreview(launched, parentId)
    await invokeFromPage(page, 'linkPreview.openAsTab')
    await waitFor(async () => (await view()).activeTabId !== parentId)
    await expectActive('preview opened as a tab', (await view()).activeTabId as string)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
    fs.rmSync(extensionDir, { recursive: true, force: true })
  }
})

test('link preview: the extensions menu follows the profile of the preview', async () => {
  const server = await startServer()
  const extensionDir = writeExtension()
  const launched = await launchApp()
  try {
    const { page, view } = launched
    const parentProfile = (await view()).profiles[0].id
    await invokeFromPage(page, 'profiles.create', { name: 'Work' })
    await waitFor(async () => (await view()).profiles.length === 2)
    const previewProfile = (await view()).profiles.find((profile) => profile.id !== parentProfile)?.id as string
    await invokeFromPage(page, 'extensions.loadUnpacked', { directory: extensionDir })
    await waitFor(async () => (await view()).extensions.some((item) => item.profiles[previewProfile] === 'on'))
    const extensionId = (await view()).extensions[0].id
    await invokeFromPage(page, 'extensions.setEnabled', { extensionId, profileId: parentProfile, enabled: false })
    await waitFor(async () => (await view()).extensions[0].profiles[parentProfile] === 'off')

    const parentId = await createLoadedTab(launched, `${server.url}/page1`)
    const previewId = await openPreview(launched, parentId)
    const toggle = page.locator('.nav-extensions-toggle')
    await expect(toggle).not.toHaveAttribute('aria-haspopup', 'menu')

    await invokeFromPage(page, 'tabs.openInProfile', { tabId: previewId, profileId: previewProfile })
    await waitFor(async () => (await view()).tabs[previewId]?.record.profileId === previewProfile)
    await expect(toggle).toHaveAttribute('aria-haspopup', 'menu')

    await invokeFromPage(page, 'linkPreview.close')
    await expect(toggle).not.toHaveAttribute('aria-haspopup', 'menu')
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
    fs.rmSync(extensionDir, { recursive: true, force: true })
  }
})
