import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test, expect } from '@playwright/test'
import { cleanupUserData, invokeFromPage, launchApp, waitFor } from '../harness/app'
import type { ElectronApplication } from '@playwright/test'

test('top folders expand inline and keep the active tab visible when closed', async () => {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-top-folders-'))
  const launched = await launchApp({ userDataDir })
  const page = launched.page
  const view = () => launched.view()
  try {
    await invokeFromPage(page, 'shell.updateSettings', { patch: { tabLayout: 'top' } })
    await waitFor(async () => (await page.locator('[data-testid="topbar"]').count()) > 0)
    const initial = await view()
    const spaceId = initial.activeSpaceId
    const first = await invokeFromPage(page, 'tabs.create', { url: 'about:blank', background: false })
    const firstId = (first as { result: string }).result
    const folderResponse = await invokeFromPage(page, 'spaces.createFolder', {
      spaceId,
      name: 'Lavoro',
      tabId: firstId
    })
    const folderId = (folderResponse as { result: string }).result
    const second = await invokeFromPage(page, 'tabs.create', { url: 'about:blank', background: false })
    const secondId = (second as { result: string }).result
    const childResponse = await invokeFromPage(page, 'spaces.createFolder', {
      spaceId,
      name: 'Clienti',
      tabId: secondId,
      parentId: folderId
    })
    expect((childResponse as { ok: boolean }).ok).toBe(true)
    await waitFor(async () => (await page.locator('[data-testid="strip-folder"]:not([data-collapsed])').count()) === 2)
    await waitFor(async () => (await page.locator('[data-testid="strip-tab"]:not([data-collapsed])').count()) === 2)
    expect(await page.locator(`[data-testid="strip-tab"]:not([data-collapsed])[data-strip-tab="${secondId}"]`).count()).toBe(1)

    const openClienti = page.locator('[data-testid="strip-folder"]:not([data-collapsed])', { hasText: 'Clienti' })
    expect(await openClienti.locator('.strip-folder-count').count()).toBe(0)

    const workFolder = page.locator('[data-testid="strip-folder"]:not([data-collapsed])', { hasText: 'Lavoro' })
    await workFolder.click()
    await waitFor(async () => (await view()).folders.find((folder) => folder.id === folderId)?.collapsed === true)
    await waitFor(async () => (await page.locator('[data-testid="strip-folder"]:not([data-collapsed])').count()) === 1)
    const closedWork = page.locator('[data-testid="strip-folder"]:not([data-collapsed])', { hasText: 'Lavoro' })
    expect(await closedWork.locator('.strip-folder-count').textContent()).toBe('1')
    await waitFor(async () => (await page.locator('[data-testid="strip-tab"]:not([data-collapsed])').count()) === 1)
    expect(await page.locator(`[data-testid="strip-tab"]:not([data-collapsed])[data-strip-tab="${secondId}"]`).count()).toBe(1)
    expect(await page.locator('[data-testid="strip-folder"]:not([data-collapsed])').first().getAttribute('data-open')).toBe('false')

    const unloadButton = page.locator(`[data-testid="strip-tab"]:not([data-collapsed])[data-strip-tab="${secondId}"] [data-part="icon-button"]`)
    expect(await unloadButton.getAttribute('aria-label')).toBe('Unload tab')

    await workFolder.click()
    await waitFor(async () => (await view()).folders.find((folder) => folder.id === folderId)?.collapsed === false)
    await waitFor(async () => (await page.locator('[data-testid="strip-folder"]:not([data-collapsed])').count()) === 2)
    await waitFor(async () => (await page.locator('[data-testid="strip-tab"]:not([data-collapsed])').count()) === 2)
  } finally {
    await launched.app.close().catch(() => undefined)
    await cleanupUserData(userDataDir)
  }
})

test('top tab widths stay fixed on hover and selection', async () => {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-top-width-'))
  const launched = await launchApp({ userDataDir })
  const page = launched.page
  const view = () => launched.view()
  try {
    await invokeFromPage(page, 'shell.updateSettings', { patch: { tabLayout: 'top' } })
    await waitFor(async () => (await page.locator('[data-testid="topbar"]').count()) > 0)
    for (let index = 0; index < 3; index += 1) {
      await invokeFromPage(page, 'tabs.create', { url: 'about:blank', background: false })
    }
    await waitFor(async () => (await page.locator('[data-testid="strip-tab"]:not([data-collapsed])').count()) >= 3)
    await page.waitForTimeout(400)
    const widths = (): Promise<number[]> =>
      page.evaluate(() =>
        [...document.querySelectorAll('[data-testid="strip-tab"]:not([data-collapsed])')].map((element) =>
          Math.round(element.getBoundingClientRect().width)
        )
      )
    const before = await widths()
    expect(before.length).toBeGreaterThanOrEqual(3)
    expect(new Set(before).size).toBe(1)
    expect(before[0]).toBeLessThanOrEqual(200)
    expect(before[0]).toBeGreaterThanOrEqual(120)
    const firstTab = page.locator('[data-testid="strip-tab"]:not([data-collapsed])').first()
    await firstTab.hover()
    expect(await widths()).toEqual(before)
    await firstTab.click()
    await waitFor(async () => (await view()).activeTabId !== null)
    expect(await widths()).toEqual(before)
    await waitFor(async () => (await page.locator('[data-testid="strip-tab"]:not([data-collapsed]).active').count()) === 1)
    expect(await widths()).toEqual(before)
  } finally {
    await launched.app.close().catch(() => undefined)
    await cleanupUserData(userDataDir)
  }
})

async function panelRowCount(app: ElectronApplication): Promise<number> {
  return app.evaluate(async (electronModule) => {
    const contents = electronModule.webContents
      .getAllWebContents()
      .find((item) => !item.isDestroyed() && item.getURL().includes('/tabspanel/index.html'))
    if (!contents) {
      return 0
    }
    const value = await contents.executeJavaScript("document.querySelectorAll('.tabspanel-row').length", true)
    return typeof value === 'number' ? value : 0
  })
}

test('the overflow button still opens the all-tabs panel', async () => {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-top-overflow-'))
  const launched = await launchApp({ userDataDir })
  const page = launched.page
  const view = (): Promise<ViewState> => launched.view()
  try {
    await invokeFromPage(page, 'shell.updateSettings', { patch: { tabLayout: 'top' } })
    await waitFor(async () => (await page.locator('[data-testid="topbar"]').count()) > 0)
    for (let index = 0; index < 12; index += 1) {
      await invokeFromPage(page, 'tabs.create', { url: 'about:blank', background: false })
    }
    await page.waitForTimeout(300)
    await waitFor(async () => (await page.locator('[data-testid="strip-overflow"]').count()) > 0)
    await page.locator('[data-testid="strip-overflow"]').click()
    await waitFor(async () => Boolean((await view()).tabSpanel?.open))
    await waitFor(async () => (await panelRowCount(launched.app)) >= 12)
    const row = page.locator('[data-testid="topbar"]')
    expect(await row.count()).toBe(1)
    await page.evaluate(() => window.pola.invoke('spaces.closeTabPanel'))
    await waitFor(async () => !(await view()).tabSpanel?.open)
  } finally {
    await launched.app.close().catch(() => undefined)
    await cleanupUserData(userDataDir)
  }
})
