import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test, expect } from '@playwright/test'
import type { ElectronApplication } from '@playwright/test'
import { cleanupUserData, invokeFromPage, launchApp, waitFor } from '../harness/app'

async function panelEval<T>(app: ElectronApplication, code: string): Promise<T | null> {
  return app.evaluate(async (electronModule, script: string) => {
    const contents = electronModule.webContents
      .getAllWebContents()
      .find((item) => !item.isDestroyed() && item.getURL().includes('/tabspanel/index.html'))
    if (!contents) {
      return null
    }
    return contents.executeJavaScript(script, true)
  }, code)
}

async function panelRowCount(app: ElectronApplication): Promise<number> {
  const count = await panelEval<number>(app, "document.querySelectorAll('.tabspanel-row').length")
  return count ?? 0
}

async function panelReady(app: ElectronApplication): Promise<void> {
  await waitFor(async () => {
    const count = await panelRowCount(app)
    return count > 0
  })
}

test('folder panel opens tabs and subfolders, switches tab, collapses and closes', async () => {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-top-tabs-'))
  const launched = await launchApp({ userDataDir })
  const page = launched.page
  const app = launched.app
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
    await waitFor(async () => (await page.locator('[data-testid="strip-folder"]').count()) > 0)

    await page.locator('[data-testid="strip-folder"]').first().click()
    await waitFor(async () => Boolean((await view()).tabSpanel?.open))
    await panelReady(app)
    const expandedCount = await panelRowCount(app)
    expect(expandedCount).toBe(3)

    await panelEval(
      app,
      "(() => { const rows = [...document.querySelectorAll('.tabspanel-row')]; const row = rows.find((item) => item.textContent?.includes('Clienti')); row?.click(); return true })()"
    )
    await waitFor(async () => (await panelRowCount(app)) === expandedCount - 1)

    await panelEval(
      app,
      `(() => { const row = document.querySelector('[data-tab-id="${firstId}"]'); row?.click(); return true })()`
    )
    await waitFor(async () => {
      const state = await view()
      return Boolean(state.activeTabId === firstId && !state.tabSpanel?.open)
    })

    await page.locator('[data-testid="strip-folder"]').first().click()
    await waitFor(async () => Boolean((await view()).tabSpanel?.open))
    await page.locator('[data-testid="strip-folder"]').first().click()
    await waitFor(async () => !(await view()).tabSpanel?.open)

    await page.locator('[data-testid="strip-folder"]').first().click()
    await waitFor(async () => Boolean((await view()).tabSpanel?.open))
    await panelReady(app)
    await panelEval(
      app,
      "(() => { const card = document.querySelector('.tabspanel-card'); card?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()"
    )
    await waitFor(async () => !(await view()).tabSpanel?.open)

    await page.locator('[data-testid="strip-folder"]').first().click()
    await waitFor(async () => Boolean((await view()).tabSpanel?.open))
    await panelReady(app)
    await panelEval(
      app,
      "(() => { const overlay = document.querySelector('.tabspanel-overlay'); overlay?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return true })()"
    )
    await waitFor(async () => !(await view()).tabSpanel?.open)

    await invokeFromPage(page, 'spaces.create')
    await waitFor(async () => (await page.locator('input.space-switcher-input').count()) > 0)
    await page.locator('input.space-switcher-input').fill('Nuovo spazio')
    await page.locator('input.space-switcher-input').press('Enter')
    await waitFor(async () => {
      const state = await view()
      return state.spaces.some((space) => space.name === 'Nuovo spazio')
    })
  } finally {
    await app.close().catch(() => undefined)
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
    await waitFor(async () => (await page.locator('[data-testid="strip-tab"]').count()) >= 3)
    const widths = (): Promise<number[]> =>
      page.evaluate(() =>
        [...document.querySelectorAll('[data-testid="strip-tab"]')].map((element) =>
          Math.round(element.getBoundingClientRect().width)
        )
      )
    const before = await widths()
    expect(before.length).toBeGreaterThanOrEqual(3)
    expect(new Set(before).size).toBe(1)
    expect(before[0]).toBeLessThanOrEqual(200)
    expect(before[0]).toBeGreaterThanOrEqual(120)
    const firstTab = page.locator('[data-testid="strip-tab"]').first()
    await firstTab.hover()
    expect(await widths()).toEqual(before)
    await firstTab.click()
    await waitFor(async () => (await view()).activeTabId !== null)
    expect(await widths()).toEqual(before)
    await waitFor(async () => (await page.locator('[data-testid="strip-tab"].active').count()) === 1)
    expect(await widths()).toEqual(before)
  } finally {
    await launched.app.close().catch(() => undefined)
    await cleanupUserData(userDataDir)
  }
})
