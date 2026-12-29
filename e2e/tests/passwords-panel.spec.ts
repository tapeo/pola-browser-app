import { expect, test } from '@playwright/test'
import type { ElectronApplication } from '@playwright/test'
import { cleanupUserData, execInTab, invokeFromPage, launchApp, waitFor } from '../harness/app'
import { click, openPage } from '../harness/passwords'
import { startServer } from '../harness/server'
import type { PasswordsOverlayView, ViewState } from '../../src/shared/common/types'

interface CommandResponse {
  ok: boolean
  result?: unknown
  error?: string
}

async function overrideAuth(app: ElectronApplication, allowed: boolean): Promise<void> {
  await app.evaluate((_electron, value) => {
    const hook = (globalThis as Record<string, unknown>).__polaE2E as {
      setPasswordsAuthOverride: (next: boolean | null) => void
    }
    hook.setPasswordsAuthOverride(value)
  }, allowed)
}

async function addPassword(
  page: import('@playwright/test').Page,
  site: string,
  username: string,
  password: string
): Promise<void> {
  const response = (await invokeFromPage(page, 'passwords.add', { site, username, password })) as CommandResponse
  if (!response.ok) {
    throw new Error(response.error ?? 'add failed')
  }
}

async function overlayEval<T>(app: ElectronApplication, source: string): Promise<T | null> {
  return app.evaluate(async (electronModule, code) => {
    const deadline = Date.now() + 4000
    while (Date.now() < deadline) {
      const overlay = electronModule.webContents
        .getAllWebContents()
        .find((candidate) => candidate.getURL().includes('/passwords/index.html'))
      if (overlay) {
        return (await overlay.executeJavaScript(code)) as T
      }
      await new Promise((resolve) => setTimeout(resolve, 10))
    }
    return null
  }, source)
}

async function setSearch(app: ElectronApplication, value: string): Promise<void> {
  const result = await overlayEval<boolean>(
    app,
    `(() => {
      const input = document.querySelector('.password-panel-input')
      if (!input) return false
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')
      setter.set.call(input, ${JSON.stringify(value)})
      input.dispatchEvent(new Event('input', { bubbles: true }))
      return true
    })()`
  )
  expect(result).toBe(true)
}

async function clickOverlay(app: ElectronApplication, selector: string): Promise<void> {
  const clicked = await app.evaluate(async (electronModule, target) => {
    const deadline = Date.now() + 4000
    while (Date.now() < deadline) {
      const overlay = electronModule.webContents
        .getAllWebContents()
        .find((candidate) => candidate.getURL().includes('/passwords/index.html'))
      if (overlay) {
        const rect = (await overlay.executeJavaScript(`(() => {
          const element = document.querySelector(${JSON.stringify(target)})
          if (!element) return null
          const box = element.getBoundingClientRect()
          return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) }
        })()`)) as { x: number; y: number } | null
        if (rect) {
          overlay.sendInputEvent({ type: 'mouseMove', x: rect.x, y: rect.y })
          overlay.sendInputEvent({ type: 'mouseDown', x: rect.x, y: rect.y, button: 'left', clickCount: 1 })
          overlay.sendInputEvent({ type: 'mouseUp', x: rect.x, y: rect.y, button: 'left', clickCount: 1 })
          return true
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 10))
    }
    return false
  }, selector)
  expect(clicked).toBe(true)
}

function panelOf(view: ViewState): Extract<PasswordsOverlayView, { kind: 'panel' }>['panel'] | null {
  const overlay = view.passwordsOverlay
  if (!overlay || overlay.kind !== 'panel') {
    return null
  }
  return overlay.panel
}

async function waitTabReady(app: ElectronApplication, tabId: string, pathName: string): Promise<void> {
  await waitFor(async () => {
    const ready = await execInTab(
      app,
      tabId,
      `(() => location.pathname === ${JSON.stringify(pathName)} && document.readyState === 'complete' && Boolean(document.getElementById('password')))()`
    )
    return ready === true
  }, 9000)
  await new Promise((resolve) => setTimeout(resolve, 300))
}

test('passwords panel: search, fill only on the same site, clipboard denial and switch off', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await overrideAuth(app, true)
    await addPassword(page, server.url, 'alice', 'secret-1')
    await addPassword(page, 'https://other.example', 'bob', 'secret-2')
    const tabId = await openPage(launched, `${server.url}/login`)
    await waitTabReady(app, tabId, '/login')

    const opened = (await invokeFromPage(page, 'passwords.search')) as CommandResponse
    expect(opened.ok).toBe(true)
    expect(opened.result).toBe(true)
    await waitFor(async () => panelOf(await view()) !== null)
    const panel = panelOf(await view())
    expect(panel?.site).toBe('127.0.0.1')
    const alice = panel?.entries.find((entry) => entry.username === 'alice')
    const bob = panel?.entries.find((entry) => entry.username === 'bob')
    expect(alice?.fillable).toBe(true)
    expect(bob?.fillable).toBe(false)

    await waitFor(async () => (await overlayEval<boolean>(app, `Boolean(document.querySelector('.password-panel-input'))`)) === true)
    await setSearch(app, 'other')
    await waitFor(async () => {
      const text = await overlayEval<string>(app, `(() => { const row = document.querySelector('.password-panel-row-site'); return row ? row.textContent : '' })()`)
      return text === 'other.example'
    })
    await setSearch(app, '')
    await waitFor(async () => {
      const text = await overlayEval<string>(app, `(() => { const row = document.querySelector('.password-panel-row-username'); return row ? row.textContent : '' })()`)
      return text === 'alice'
    })

    await clickOverlay(app, '.password-panel-row .ui-button-primary')
    await waitFor(async () => {
      const values = await execInTab(
        app,
        tabId,
        "document.getElementById('username').value + '|' + document.getElementById('password').value"
      )
      return values === 'alice|secret-1'
    })
    await waitFor(async () => (await view()).passwordsOverlay === null)

    await invokeFromPage(page, 'passwords.search')
    await waitFor(async () => panelOf(await view()) !== null)
    const bobId = panelOf(await view())?.entries.find((entry) => entry.username === 'bob')?.id
    const refused = (await invokeFromPage(page, 'passwords.panelFill', { id: bobId })) as CommandResponse
    expect(refused.ok).toBe(true)
    expect(refused.result).toBe(false)
    const unchanged = await execInTab(
      app,
      tabId,
      "document.getElementById('username').value + '|' + document.getElementById('password').value"
    )
    expect(unchanged).toBe('alice|secret-1')
    expect(panelOf(await view())).not.toBeNull()

    await overrideAuth(app, false)
    await clickOverlay(app, '.password-panel-row [aria-label="Copy password"]')
    await waitFor(async () => {
      const text = await overlayEval<string>(app, `(() => { const node = document.querySelector('.password-panel-error'); return node ? node.textContent : '' })()`)
      return Boolean(text)
    })
    expect(panelOf(await view())).not.toBeNull()
    await overrideAuth(app, true)
    await invokeFromPage(page, 'passwords.panelClose')
    await waitFor(async () => (await view()).passwordsOverlay === null)

    const disabled = (await invokeFromPage(page, 'passwords.setEnabled', { enabled: false })) as CommandResponse
    expect(disabled.ok).toBe(true)
    await waitFor(async () => (await view()).passwords?.enabled === false)
    await invokeFromPage(page, 'passwords.search')
    await waitFor(async () => panelOf(await view()) !== null)
    await invokeFromPage(page, 'passwords.panelClose')
    await waitFor(async () => (await view()).passwordsOverlay === null)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('passwords panel: no accounts on the site still offers the panel from the shortcut and from a field', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await overrideAuth(app, true)
    await addPassword(page, 'https://other.example', 'bob', 'secret-2')
    const tabId = await openPage(launched, `${server.url}/login`)
    await waitTabReady(app, tabId, '/login')

    await invokeFromPage(page, 'passwords.search')
    await waitFor(async () => panelOf(await view()) !== null)
    const panel = panelOf(await view())
    expect(panel?.entries.some((entry) => entry.siteMatch)).toBe(false)
    expect(panel?.entries.some((entry) => entry.fillable)).toBe(false)
    await invokeFromPage(page, 'passwords.panelClose')
    await waitFor(async () => (await view()).passwordsOverlay === null)

    await new Promise((resolve) => setTimeout(resolve, 600))
    await click(app, tabId, '#password')
    await waitFor(async () => (await view()).passwordsOverlay?.kind === 'menu')
    const menu = (await view()).passwordsOverlay
    if (!menu || menu.kind !== 'menu') {
      throw new Error('menu missing')
    }
    expect(menu.menu.items).toHaveLength(1)
    expect(menu.menu.items[0].kind).toBe('search')
    expect(menu.menu.selected).toBe(-1)
    await invokeFromPage(page, 'passwords.uiPick', { index: 0, keyboard: true })
    await waitFor(async () => panelOf(await view()) !== null)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})
