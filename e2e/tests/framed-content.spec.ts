import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

import type { ViewState } from '../../src/shared/common/types'
import {
  cleanupUserData,
  execInTab,
  invokeFromPage,
  launchApp,
  waitFor,
  waitForWindow,
  type LaunchedApp
} from '../harness/app'

interface CardRect {
  x: number
  y: number
  width: number
  height: number
}

async function cardRect(page: Page): Promise<CardRect | null> {
  return page.evaluate(() => {
    const card = document.querySelector('.content-card')
    if (!card) {
      return null
    }
    const rect = card.getBoundingClientRect()
    return { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
  })
}

async function tabViewBounds(launched: LaunchedApp, tabId: string): Promise<CardRect | null> {
  return launched.app.evaluate(({ BrowserWindow }, id) => {
    const hook = (globalThis as Record<string, unknown>).__polaE2E as {
      getTabManager: () => { getWebContents: (tabId: string) => Electron.WebContents | null }
    }
    const contents = hook.getTabManager().getWebContents(id)
    if (!contents) {
      return null
    }
    const window = BrowserWindow.getAllWindows().find((item) => item.webContents.getURL().includes('/sidebar/index.html'))
    if (!window) {
      return null
    }
    for (const child of window.contentView.children as Electron.View[]) {
      const viewContents = (child as Electron.WebContentsView).webContents
      if (viewContents && viewContents.id === contents.id) {
        return child.getBounds()
      }
    }
    return null
  }, tabId)
}

function closeEnough(left: CardRect | null, right: CardRect | null): boolean {
  if (!left || !right) {
    return false
  }
  return (
    Math.abs(left.x - right.x) <= 1 &&
    Math.abs(left.y - right.y) <= 1 &&
    Math.abs(left.width - right.width) <= 1 &&
    Math.abs(left.height - right.height) <= 1
  )
}

function expectedCard(frame: ViewState['contentFrame'], windowWidth: number, windowHeight: number): CardRect {
  return {
    x: frame.tabLeft,
    y: frame.tabTop,
    width: windowWidth - frame.tabLeft - frame.tabRight,
    height: windowHeight - frame.tabTop - frame.tabBottom
  }
}

test('framed page: setting, card geometry and native view bounds', async () => {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-framed-'))
  const launched = await launchApp({ userDataDir })
  try {
    const { page, view, app } = launched
    const created = (await invokeFromPage(page, 'tabs.create', { url: 'about:blank' })) as { ok: boolean; result: string }
    expect(created.ok).toBe(true)
    const tabId = created.result
    await waitFor(async () => (await view()).activeTabId === tabId)

    const flush = (await view()).contentFrame
    expect(flush.gutter).toBe(0)
    expect(flush.contentRadius).toBe(0)
    expect(flush.tabLeft).toBe(flush.sidebarInset)
    await expect.poll(async () => page.evaluate(() => document.documentElement.dataset.contentFrame)).toBe('flush')
    expect(await page.locator('.content-card').count()).toBe(0)
    expect(await page.locator('.content-placeholder').count()).toBe(1)

    await invokeFromPage(page, 'shell.openSettings', { section: 'appearance' })
    const settingsPage = await waitForWindow(app, '/settings/index.html')
    const toggle = settingsPage.getByRole('switch', { name: 'Page frame' })
    await expect(toggle).toHaveAttribute('aria-checked', 'false')
    await toggle.click()
    await waitFor(async () => (await view()).settings.framedContent === true)
    await expect.poll(async () => page.evaluate(() => document.documentElement.dataset.contentFrame)).toBe('framed')
    await expect.poll(async () => page.locator('.content-card').count()).toBe(1)
    expect(await page.locator('.window-frame').count()).toBe(1)

    const framed = (await view()).contentFrame
    expect(framed.gutter).toBe(8)
    expect(framed.contentRadius).toBe(10)
    expect(framed.sidebarInset).toBe(268)
    const frame = await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }))
    await waitFor(async () => closeEnough(await cardRect(page), expectedCard(framed, frame.width, frame.height)))
    await waitFor(async () => closeEnough(await tabViewBounds(launched, tabId), await cardRect(page)))
    const radius = await page.evaluate(() =>
      getComputedStyle(document.querySelector('.content-card') as Element).getPropertyValue('--content-frame-radius').trim()
    )
    expect(radius).toBe('10px')

    await invokeFromPage(page, 'themes.select', { id: 'terminal-paper' })
    await waitFor(async () => {
      const state = await view()
      return state.themes?.resolvedId === 'terminal-paper' && state.contentFrame.contentRadius === 0
    })
    const square = (await view()).contentFrame
    expect(square.gutter).toBe(8)
    await expect
      .poll(async () =>
        page.evaluate(() =>
          getComputedStyle(document.querySelector('.content-card') as Element).getPropertyValue('--content-frame-radius').trim()
        )
      )
      .toBe('0px')
    await waitFor(async () => closeEnough(await cardRect(page), expectedCard(square, frame.width, frame.height)))
    await waitFor(async () => closeEnough(await tabViewBounds(launched, tabId), await cardRect(page)))
    await invokeFromPage(page, 'themes.select', { id: 'system' })
    await waitFor(async () => {
      const state = await view()
      return state.themes?.resolvedId === 'system' && state.contentFrame.contentRadius === 10
    })

    await invokeFromPage(page, 'shell.toggleSidebar')
    await waitFor(async () => (await view()).sidebarShown === false)
    await waitFor(async () => {
      const state = await view()
      const rect = await cardRect(page)
      return state.contentFrame.tabLeft === 8 && rect !== null && Math.abs(rect.x - 8) <= 1
    })
    await invokeFromPage(page, 'shell.toggleSidebar')
    await waitFor(async () => (await view()).sidebarShown === true)

    await invokeFromPage(page, 'sidePanel.open')
    await waitFor(async () => {
      const state = await view()
      return state.panel.open && state.contentFrame.panelGap === 8 && state.contentFrame.panelRight === 8
    })
    const withPanel = (await view()).contentFrame
    await waitFor(async () => closeEnough(await tabViewBounds(launched, tabId), expectedCard(withPanel, frame.width, frame.height)))
    const headerRight = await page.evaluate(() =>
      getComputedStyle(document.querySelector('.panel-header-slot') as Element).right.trim()
    )
    expect(headerRight).toBe('8px')
    await invokeFromPage(page, 'sidePanel.close')
    await waitFor(async () => !(await view()).panel.open && (await view()).contentFrame.panelGap === 0)

    await execInTab(app, tabId, 'document.documentElement.requestFullscreen()', true)
    await waitFor(async () => (await view()).htmlFullScreen === true)
    await waitFor(async () => {
      const state = await view()
      return state.contentFrame.gutter === 0 && state.contentFrame.contentRadius === 0 && state.contentFrame.tabLeft === 0
    })
    await waitFor(async () => {
      const bounds = await tabViewBounds(launched, tabId)
      return bounds !== null && bounds.x === 0 && bounds.y === 0 && bounds.width === frame.width && bounds.height === frame.height
    })
    await execInTab(app, tabId, 'document.exitFullscreen()', true)
    await waitFor(async () => (await view()).htmlFullScreen === false)
    await waitFor(async () => {
      const state = await view()
      return state.contentFrame.gutter === 8 && state.contentFrame.contentRadius === 10
    })

    await expect(toggle).toHaveAttribute('aria-checked', 'true')
    await toggle.click()
    await waitFor(async () => (await view()).settings.framedContent === false)
    await expect.poll(async () => page.evaluate(() => document.documentElement.dataset.contentFrame)).toBe('flush')
    await expect.poll(async () => page.locator('.content-card').count()).toBe(0)
    await expect.poll(async () => page.locator('.content-placeholder').count()).toBe(1)
    const disabled = (await view()).contentFrame
    expect(disabled.gutter).toBe(0)
    expect(disabled.contentRadius).toBe(0)
    expect(disabled.tabLeft).toBe(disabled.sidebarInset)
  } finally {
    await launched.app.close().catch(() => undefined)
    await cleanupUserData(userDataDir)
  }
})

test('framed page: the setting survives a restart', async () => {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-framed-restart-'))
  let launched = await launchApp({ userDataDir })
  try {
    const { page, view } = launched
    await invokeFromPage(page, 'shell.updateSettings', { patch: { framedContent: true } })
    await waitFor(async () => (await view()).settings.framedContent === true)
    await expect.poll(async () => page.evaluate(() => document.documentElement.dataset.contentFrame)).toBe('framed')
  } finally {
    await launched.app.close().catch(() => undefined)
  }
  launched = await launchApp({ userDataDir })
  try {
    const { page, view } = launched
    await waitFor(async () => (await view()).settings.framedContent === true)
    await expect.poll(async () => page.evaluate(() => document.documentElement.dataset.contentFrame)).toBe('framed')
    expect((await view()).contentFrame.gutter).toBe(8)
    expect((await view()).contentFrame.contentRadius).toBe(10)
  } finally {
    await launched.app.close().catch(() => undefined)
    await cleanupUserData(userDataDir)
  }
})
