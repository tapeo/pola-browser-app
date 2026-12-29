import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import type { AddressInfo } from 'node:net'
import { test, expect, type ElectronApplication, type Page } from '@playwright/test'
import { cleanupUserData, execInTab, invokeFromPage, launchApp, waitFor } from '../harness/app'
import { startServer } from '../harness/server'

interface BarSnapshot {
  visible: boolean
  bounds: { x: number; y: number; width: number; height: number }
  info: {
    phase: string
    privateTab: string
    fill: string
    border: string
    segment: string
    loadingBarVar: string
    windowBgVar: string
    bodyBg: string
    regionBg: string
  } | null
}

async function readBar(app: ElectronApplication): Promise<BarSnapshot | null> {
  return app.evaluate(async ({ BrowserWindow }) => {
    const windows = BrowserWindow.getAllWindows()
    const main = windows.find((window) => window.webContents.getURL().includes('/sidebar/index.html'))
    const bar = windows.find((window) => window !== main && window.webContents.getURL() === 'about:blank')
    if (!bar || bar.isDestroyed()) {
      return null
    }
    const visible = bar.isVisible()
    const bounds = bar.getBounds()
    const info = (await bar.webContents.executeJavaScript(
      `(() => {
        const barEl = document.querySelector('.pola-bar')
        if (!barEl) return null
        const fill = barEl.querySelector('.f-body')
        const border = barEl.querySelector('.b-body')
        const segment = barEl.querySelector('.pola-segment')
        const region = document.getElementById('pola-loading-bar-root')
        const cs = getComputedStyle(document.documentElement)
        return {
          phase: barEl.dataset.phase || '',
          privateTab: barEl.dataset.private || '',
          fill: fill ? getComputedStyle(fill).backgroundColor : '',
          border: border ? getComputedStyle(border).borderTopColor : '',
          segment: segment ? getComputedStyle(segment).backgroundColor : '',
          loadingBarVar: cs.getPropertyValue('--loading-bar').trim(),
          windowBgVar: cs.getPropertyValue('--window-bg').trim(),
          bodyBg: getComputedStyle(document.body).backgroundColor,
          regionBg: region ? getComputedStyle(region).backgroundColor : ''
        }
      })()`
    )) as BarSnapshot['info']
    return { visible, bounds, info }
  })
}

async function createdTab(page: Page, url: string, profileId?: string): Promise<string> {
  const args: Record<string, unknown> = { url }
  if (profileId) {
    args.profileId = profileId
  }
  const created = await invokeFromPage(page, 'tabs.create', args)
  return (created as { ok: boolean; result: string }).result
}

async function closedPortUrl(): Promise<string> {
  const server = net.createServer()
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
  const address = server.address() as AddressInfo
  await new Promise<void>((resolve) => server.close(() => resolve()))
  return `http://127.0.0.1:${address.port}/`
}

function writeTheme(filePath: string, lightAccent: string, darkAccent: string): void {
  fs.writeFileSync(
    filePath,
    JSON.stringify({
      version: 1,
      name: 'Ember variant',
      appearance: 'system',
      variants: {
        light: { base: { background: '#f7f7f7', foreground: '#111111', accent: lightAccent } },
        dark: { base: { background: '#121212', foreground: '#eeeeee', accent: darkAccent } }
      }
    }),
    'utf8'
  )
}

test('loading bar: follows a user theme, live changes and light and dark modes', async () => {
  const server = await startServer()
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-loading-bar-'))
  const themesDir = path.join(userDataDir, 'themes')
  fs.mkdirSync(themesDir, { recursive: true })
  const themePath = path.join(themesDir, 'ember.json')
  writeTheme(themePath, '#1e3a8a', '#93c5fd')
  const launched = await launchApp({ userDataDir })
  try {
    const { app, page, view } = launched
    await invokeFromPage(page, 'themes.select', { id: 'ember', slot: 'light' })
    await invokeFromPage(page, 'themes.select', { id: 'ember', slot: 'dark' })
    await invokeFromPage(page, 'themes.setMode', { mode: 'light' })
    await waitFor(async () => {
      const state = await view()
      return state.themes?.lightId === 'ember' && state.themes?.darkId === 'ember'
    })

    const tabId = await createdTab(page, `${server.url}/slow-page?ms=12000`)
    await waitFor(async () => {
      const bar = await readBar(app)
      return Boolean(bar && bar.visible && bar.info && bar.info.phase === 'pulse')
    })
    const focusedUrl = await app.evaluate(({ webContents }) => webContents.getFocusedWebContents()?.getURL() ?? '')
    expect(focusedUrl).not.toBe('about:blank')
    const pulse = await readBar(app)
    expect(pulse?.info?.fill).toBe('rgb(30, 58, 138)')
    expect(pulse?.info?.bodyBg).toBe('rgba(0, 0, 0, 0)')
    expect(pulse?.info?.regionBg).toBe('rgba(0, 0, 0, 0)')
    expect(pulse?.bounds.width).toBe(136)
    expect(pulse?.bounds.height).toBe(10)

    writeTheme(themePath, '#047857', '#93c5fd')
    await waitFor(async () => {
      const bar = await readBar(app)
      return bar?.info?.fill === 'rgb(4, 120, 87)'
    }, 8000)

    await invokeFromPage(page, 'themes.setMode', { mode: 'dark' })
    await waitFor(async () => {
      const bar = await readBar(app)
      return bar?.info?.fill === 'rgb(147, 197, 253)'
    }, 8000)

    await waitFor(async () => {
      const bar = await readBar(app)
      return bar?.info?.phase === 'track'
    }, 8000)
    const track = await readBar(app)
    expect(track?.info?.segment).toBe('rgb(147, 197, 253)')
    expect(track?.info?.border).toBe('rgb(18, 18, 18)')

    await waitFor(async () => {
      const state = await view()
      const runtime = state.tabs[tabId]?.runtime
      return Boolean(runtime && runtime.loaded && !runtime.navigating && !runtime.error)
    }, 16000)
    await waitFor(async () => {
      const bar = await readBar(app)
      return !bar || !bar.visible || !bar.info || bar.info.phase === 'hidden'
    })
  } finally {
    await launched.app.close()
    await cleanupUserData(userDataDir)
    await server.close()
  }
})

test('loading bar: private tabs use the private color', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { app, page, view } = launched
    await invokeFromPage(page, 'themes.setMode', { mode: 'light' })
    const tabId = await createdTab(page, `${server.url}/slow-page?ms=1200`, 'private')
    await waitFor(async () => {
      const bar = await readBar(app)
      return Boolean(bar && bar.visible && bar.info && bar.info.phase !== 'hidden')
    })
    const bar = await readBar(app)
    expect(bar?.info?.privateTab).toBe('true')
    expect(bar?.info?.fill).toBe('rgb(175, 82, 222)')
    await waitFor(async () => {
      const state = await view()
      const runtime = state.tabs[tabId]?.runtime
      return Boolean(runtime && runtime.loaded && !runtime.navigating)
    })
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('page cover: error, interrupted load, crash and reload', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { app, page, view } = launched
    const firstTab = await createdTab(page, `${server.url}/page1`)
    await waitFor(async () => {
      const state = await view()
      return Boolean(state.tabs[firstTab]?.runtime.loaded && !state.tabs[firstTab].runtime.navigating)
    })

    await app.evaluate(async (_electron, tabId) => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as {
        getTabManager: () => { getWebContents: (id: string) => Electron.WebContents | null }
      }
      const contents = hook.getTabManager().getWebContents(tabId)
      contents?.forcefullyCrashRenderer()
    }, firstTab)
    await waitFor(async () => {
      const state = await view()
      return Boolean(state.tabs[firstTab]?.runtime.crashed)
    })
    await expect(page.locator('[data-testid="page-cover"]')).toHaveAttribute('data-kind', 'crashed')
    await expect(page.locator('[data-testid="page-cover"]')).toContainText('This tab crashed')
    await page.locator('[data-testid="page-cover"] button').click()
    await waitFor(async () => {
      const state = await view()
      return Boolean(
        state.tabs[firstTab] &&
          !state.tabs[firstTab].runtime.crashed &&
          !state.tabs[firstTab].runtime.navigating &&
          state.tabs[firstTab].runtime.loaded
      )
    }, 15000)
    await expect(page.locator('[data-testid="page-cover"]')).toHaveCount(0)

    const slowTab = await createdTab(page, `${server.url}/slow-page?ms=5000`)
    await waitFor(async () => {
      const state = await view()
      return Boolean(state.tabs[slowTab]?.runtime.navigating)
    })
    await waitFor(async () => {
      const bar = await readBar(app)
      return Boolean(bar && bar.visible)
    })
    await invokeFromPage(page, 'tabs.stop')
    await waitFor(async () => {
      const state = await view()
      return Boolean(state.tabs[slowTab]?.runtime.interrupted)
    })
    await expect(page.locator('[data-testid="page-cover"]')).toHaveAttribute('data-kind', 'interrupted')
    await expect(page.locator('[data-testid="page-cover"]')).toContainText('Page not loaded')

    const unavailable = await closedPortUrl()
    const errorTab = await createdTab(page, unavailable)
    await waitFor(async () => {
      const state = await view()
      return Boolean(state.tabs[errorTab]?.runtime.error)
    })
    await expect(page.locator('[data-testid="page-cover"]')).toHaveAttribute('data-kind', 'error')
    await expect(page.locator('[data-testid="page-cover"]')).toContainText('refused the connection')
    await expect(page.locator('[data-testid="page-cover"] button')).toContainText('Try again')
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('page loading: an about:blank popup filled by script is shown without a cover', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { app, page, view } = launched
    const openerTab = await createdTab(page, `${server.url}/blank-popup`)
    await waitFor(async () => {
      const state = await view()
      return Boolean(state.activeTabId === openerTab && state.tabs[openerTab]?.runtime.loaded)
    })
    await execInTab(app, openerTab, "document.getElementById('open-blank').click()")
    await waitFor(async () => {
      const state = await view()
      return Object.keys(state.tabs).length === 2
    })
    let popupTabId = ''
    await waitFor(async () => {
      const state = await view()
      const id = Object.keys(state.tabs).find((tabId) => tabId !== openerTab)
      if (!id) {
        return false
      }
      popupTabId = id
      return Boolean(state.tabs[id].runtime.loaded)
    })
    await waitFor(async () => {
      const snapshot = await execInTab(app, popupTabId, 'document.title')
      return snapshot === 'Blank popup filled'
    })
    expect(await page.locator('[data-testid="page-cover"]').count()).toBe(0)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})
