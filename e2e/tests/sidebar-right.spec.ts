import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { expect, test } from '@playwright/test'
import type { Locator } from '@playwright/test'

import { cleanupUserData, invokeFromPage, launchApp, waitFor, type LaunchedApp } from '../harness/app'

async function trafficLights(launched: LaunchedApp): Promise<{ x: number; width: number }> {
  return launched.app.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows().find((item) => item.webContents.getURL().includes('/sidebar/index.html'))
    if (!window) {
      throw new Error('main window not found')
    }
    return { x: window.getWindowButtonPosition()?.x ?? -1, width: window.getContentBounds().width }
  })
}

async function expectInside(inner: Locator, outer: Locator): Promise<void> {
  await expect(inner).toBeVisible()
  await expect
    .poll(async () => {
      const box = await inner.boundingBox()
      const bounds = await outer.boundingBox()
      if (!box || !bounds) {
        return false
      }
      return box.x >= bounds.x && box.x + box.width <= bounds.x + bounds.width && box.y >= bounds.y
    })
    .toBe(true)
}

test('right sidebar: traffic lights, space popovers and extensions menu stay over the sidebar', async () => {
  test.skip(process.platform !== 'darwin', 'traffic lights are macOS only')
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-right-'))
  const extensionDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-right-ext-'))
  fs.mkdirSync(path.join(userDataDir, 'themes'), { recursive: true })
  fs.writeFileSync(
    path.join(userDataDir, 'themes', 'right.json'),
    JSON.stringify({ version: 1, name: 'Right', layout: { 'sidebar-position': 'right' } }),
    'utf8'
  )
  fs.writeFileSync(
    path.join(extensionDir, 'manifest.json'),
    JSON.stringify({ manifest_version: 3, name: 'Right Side Extension', version: '1.0.0', action: { default_title: 'Right' } }),
    'utf8'
  )
  const launched = await launchApp({ userDataDir })
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'themes.select', { id: 'right' })
    await expect.poll(async () => page.evaluate(() => document.documentElement.dataset.sidebarSide)).toBe('right')
    await expect.poll(async () => trafficLights(launched).then((lights) => lights.width - lights.x)).toBe(76)
    await app.evaluate(({ BrowserWindow }) => {
      const window = BrowserWindow.getAllWindows().find((item) => item.webContents.getURL().includes('/sidebar/index.html'))
      window?.setSize(980, 700)
    })
    await expect.poll(async () => trafficLights(launched)).toEqual({ x: 904, width: 980 })

    await invokeFromPage(page, 'shell.updateSettings', { patch: { sidebarWidth: 200 } })
    const sidebar = page.locator('aside.sidebar')
    await expect.poll(async () => (await sidebar.boundingBox())?.width).toBe(200)
    const space = page.locator('.space-button').first()
    await space.hover()
    await expectInside(page.locator('.space-tooltip'), sidebar)
    await space.dblclick()
    await expectInside(page.locator('.space-rename-popover'), sidebar)
    await page.keyboard.press('Escape')

    const loaded = await invokeFromPage(page, 'extensions.loadUnpacked', { directory: extensionDir })
    expect((loaded as { ok: boolean }).ok).toBe(true)
    await invokeFromPage(page, 'tabs.create', { url: 'about:blank' })
    await waitFor(async () => (await view()).extensions.some((item) => Object.values(item.profiles).includes('on')))
    const toggle = page.locator('.nav-extensions-toggle')
    await expect(toggle).toHaveAttribute('aria-haspopup', 'menu')
    await toggle.click()
    await expectInside(page.locator('.extensions-menu'), sidebar)

    await invokeFromPage(page, 'themes.select', { id: 'system' })
    await expect.poll(async () => trafficLights(launched).then((lights) => lights.x)).toBe(16)
  } finally {
    await launched.app.close()
    await cleanupUserData(userDataDir)
    await cleanupUserData(extensionDir)
  }
})
