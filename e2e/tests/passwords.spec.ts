import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test, expect } from '@playwright/test'
import { cleanupUserData, execInTab, invokeFromPage, launchApp, waitFor, waitForWindow } from '../harness/app'
import { startServer } from '../harness/server'
import type { ViewState } from '../../src/shared/common/types'

interface PasswordListResult {
  entries: {
    id: string
    site: string
    url: string
    username: string
    lastUsedAt: number
  }[]
  corrupted: boolean
  supported: boolean
}

interface CommandResponse {
  ok: boolean
  result?: unknown
  error?: string
}

async function listPasswords(page: import('@playwright/test').Page): Promise<PasswordListResult> {
  const response = (await invokeFromPage(page, 'passwords.list')) as CommandResponse
  if (!response.ok) {
    throw new Error(response.error ?? 'list failed')
  }
  return response.result as PasswordListResult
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

async function overrideAuth(app: import('@playwright/test').ElectronApplication): Promise<void> {
  await app.evaluate(() => {
    const hook = (globalThis as Record<string, unknown>).__polaE2E as {
      setPasswordsAuthOverride: (value: boolean | null) => void
    }
    hook.setPasswordsAuthOverride(true)
  })
}

async function clickTabElement(
  app: import('@playwright/test').ElectronApplication,
  tabId: string,
  selector: string
): Promise<void> {
  const center = (await execInTab(
    app,
    tabId,
    `(() => {
      const element = document.querySelector(${JSON.stringify(selector)})
      if (!element) return null
      const rect = element.getBoundingClientRect()
      return { x: Math.round(rect.x + rect.width / 2), y: Math.round(rect.y + rect.height / 2) }
    })()`
  )) as { x: number; y: number } | null
  if (!center) {
    throw new Error(`element not found: ${selector}`)
  }
  await app.evaluate((electronModule, payload) => {
    const hook = (globalThis as Record<string, unknown>).__polaE2E as {
      getTabManager: () => { getWebContents: (id: string) => Electron.WebContents | null }
    }
    const wc = hook.getTabManager().getWebContents(payload.tabId)
    if (!wc) {
      return
    }
    wc.sendInputEvent({ type: 'mouseMove', x: payload.x, y: payload.y })
    wc.sendInputEvent({ type: 'mouseDown', x: payload.x, y: payload.y, button: 'left', clickCount: 1 })
    wc.sendInputEvent({ type: 'mouseUp', x: payload.x, y: payload.y, button: 'left', clickCount: 1 })
  }, { tabId, x: center.x, y: center.y })
}

async function clickContentsElement(
  app: import('@playwright/test').ElectronApplication,
  urlPart: string,
  selector: string
): Promise<void> {
  await app.evaluate(async (electronModule, payload) => {
    const wc = electronModule.webContents.getAllWebContents().find((item) => item.getURL().includes(payload.urlPart))
    if (!wc) {
      return
    }
    const center = (await wc.executeJavaScript(`(() => {
      const element = document.querySelector(${JSON.stringify(payload.selector)})
      if (!element) return null
      const rect = element.getBoundingClientRect()
      return { x: Math.round(rect.x + rect.width / 2), y: Math.round(rect.y + rect.height / 2) }
    })()`)) as { x: number; y: number } | null
    if (!center) {
      return
    }
    wc.sendInputEvent({ type: 'mouseMove', x: center.x, y: center.y })
    wc.sendInputEvent({ type: 'mouseDown', x: center.x, y: center.y, button: 'left', clickCount: 1 })
    wc.sendInputEvent({ type: 'mouseUp', x: center.x, y: center.y, button: 'left', clickCount: 1 })
  }, { urlPart, selector })
}

test('passwords: settings list, reveal, copy, export and import CSV', async () => {
  const server = await startServer()
  const launched = await launchApp()
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-passwords-e2e-'))
  try {
    const { page, view, app } = launched
    await overrideAuth(app)
    await addPassword(page, server.url, 'alice', 'secret-1')
    let listed = await listPasswords(page)
    expect(listed.entries).toHaveLength(1)
    expect(listed.entries[0].site).toBe('127.0.0.1')
    expect(listed.entries[0].username).toBe('alice')
    const id = listed.entries[0].id

    const revealed = (await invokeFromPage(page, 'passwords.reveal', { id })) as CommandResponse
    expect(revealed.ok).toBe(true)
    expect(revealed.result).toBe('secret-1')

    const copied = (await invokeFromPage(page, 'passwords.copy', { id })) as CommandResponse
    expect(copied.ok).toBe(true)
    const clipboardText = await app.evaluate((electronModule) => electronModule.clipboard.readText())
    expect(clipboardText).toBe('secret-1')

    const exportPath = path.join(tempDir, 'export.csv')
    await app.evaluate((_electron, target) => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as {
        setDialogStub: (stub: unknown) => void
      }
      hook.setDialogStub({ save: target })
    }, exportPath)
    const exported = (await invokeFromPage(page, 'passwords.exportCsv')) as CommandResponse
    expect(exported.ok).toBe(true)
    expect(exported.result).toBe(exportPath)
    const csvText = fs.readFileSync(exportPath, 'utf8')
    expect(csvText).toContain('name,url,username,password,note')
    expect(csvText).toContain('alice,secret-1')

    const importPath = path.join(tempDir, 'import.csv')
    fs.writeFileSync(
      importPath,
      'name,url,username,password,note\nImported,https://imported.example,bob,secret-2,\n',
      'utf8'
    )
    await app.evaluate((_electron, payload) => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as {
        setDialogStub: (stub: unknown) => void
      }
      hook.setDialogStub({ open: [payload.path], message: payload.message })
    }, { path: importPath, message: 1 })
    const imported = (await invokeFromPage(page, 'passwords.importCsv')) as CommandResponse
    expect(imported.ok).toBe(true)
    expect(imported.result).toEqual({ imported: 1, skipped: 0, trashed: false })
    listed = await listPasswords(page)
    expect(listed.entries).toHaveLength(2)
    expect(listed.entries.some((entry) => entry.site === 'imported.example' && entry.username === 'bob')).toBe(true)
    const dialogCalls = await app.evaluate(() => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as {
        getDialogCalls: () => { kind: string; buttons: string[] }[]
      }
      return hook.getDialogCalls()
    })
    expect(dialogCalls.some((call) => call.kind === 'message' && call.buttons.length === 2)).toBe(true)

    const removed = (await invokeFromPage(page, 'passwords.remove', { id })) as CommandResponse
    expect(removed.ok).toBe(true)
    listed = await listPasswords(page)
    expect(listed.entries).toHaveLength(1)

    const disabled = (await invokeFromPage(page, 'passwords.setEnabled', { enabled: false })) as CommandResponse
    expect(disabled.ok).toBe(true)
    await waitFor(async () => {
      const state = (await view()) as ViewState
      return state.passwords?.enabled === false
    })
    await invokeFromPage(page, 'passwords.setEnabled', { enabled: true })
    const rawVault = fs.readFileSync(path.join(launched.userDataDir, 'passwords.vault'), 'utf8')
    expect(rawVault).not.toContain('secret-1')
    expect(rawVault).not.toContain('alice')
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
    fs.rmSync(tempDir, { recursive: true, force: true })
  }
})

test('passwords: fill menu, save prompt, failed login and never for this site', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await overrideAuth(app)
    await addPassword(page, server.url, 'alice', 'secret-1')
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/login` })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].runtime.loaded && current.tabs[id].record.url.includes('/login'))
    })
    const tabId = (await view()).activeTabId as string
    await clickTabElement(app, tabId, '#password')
    await waitFor(async () => {
      const state = await view()
      const overlay = state.passwordsOverlay
      return Boolean(
        overlay && overlay.kind === 'menu' && overlay.menu.items.some((item) => item.kind === 'entry')
      )
    })
    const menu = (await view()).passwordsOverlay
    expect(menu?.kind).toBe('menu')
    await new Promise((resolve) => setTimeout(resolve, 150))
    await execInTab(
      app,
      tabId,
      "document.getElementById('password').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))"
    )
    await waitFor(async () => {
      const values = await execInTab(
        app,
        tabId,
        "document.getElementById('username').value + '|' + document.getElementById('password').value"
      )
      return values === 'alice|secret-1'
    })
    await waitFor(async () => (await view()).passwordsOverlay === null)

    const submitLogin = async (username: string, password: string): Promise<void> => {
      await execInTab(app, tabId, `location.href = ${JSON.stringify(`${server.url}/login`)}`)
      await waitFor(async () => {
        const current = await view()
        return Boolean(
          current.tabs[tabId].runtime.loaded &&
            current.tabs[tabId].record.url.endsWith('/login') &&
            current.tabs[tabId].runtime.loading === false
        )
      })
      await execInTab(
        app,
        tabId,
        `(() => {
          const username = document.getElementById('username')
          const password = document.getElementById('password')
          username.value = ${JSON.stringify(username)}
          password.value = ${JSON.stringify(password)}
          return true
        })()`
      )
      await execInTab(app, tabId, "document.getElementById('submit').click()")
    }

    await submitLogin('newuser', 'newpass')
    await waitFor(async () => {
      const state = await view()
      const overlay = state.passwordsOverlay
      return Boolean(
        overlay && overlay.kind === 'prompt' && overlay.prompt.variant === 'save' && overlay.prompt.site === '127.0.0.1'
      )
    }, 6000)
    await new Promise((resolve) => setTimeout(resolve, 600))
    const saved = (await invokeFromPage(page, 'passwords.promptSave', { username: 'newuser' })) as CommandResponse
    expect(saved.ok).toBe(true)
    let listed = await listPasswords(page)
    expect(listed.entries).toHaveLength(2)
    expect(listed.entries.some((entry) => entry.username === 'newuser')).toBe(true)
    await waitFor(async () => (await view()).passwordsOverlay === null)

    await execInTab(app, tabId, `location.href = ${JSON.stringify(`${server.url}/login?fail=1`)}`)
    await waitFor(async () => {
      const current = await view()
      return Boolean(current.tabs[tabId].record.url.includes('fail=1') && current.tabs[tabId].runtime.loading === false)
    })
    await execInTab(
      app,
      tabId,
      `(() => {
        document.getElementById('username').value = 'baduser'
        document.getElementById('password').value = 'badpass'
        document.getElementById('submit').click()
        return true
      })()`
    )
    await new Promise((resolve) => setTimeout(resolve, 1800))
    expect((await view()).passwordsOverlay).toBeNull()
    listed = await listPasswords(page)
    expect(listed.entries).toHaveLength(2)

    await submitLogin('skipme', 'skippass')
    await waitFor(async () => {
      const state = await view()
      const overlay = state.passwordsOverlay
      return Boolean(overlay && overlay.kind === 'prompt')
    }, 6000)
    const dismissed = (await invokeFromPage(page, 'passwords.promptDismiss')) as CommandResponse
    expect(dismissed.ok).toBe(true)
    listed = await listPasswords(page)
    expect(listed.entries).toHaveLength(2)
    await waitFor(async () => (await view()).passwordsOverlay === null)

    await submitLogin('neveruser', 'neverpass')
    await waitFor(async () => {
      const state = await view()
      const overlay = state.passwordsOverlay
      return Boolean(overlay && overlay.kind === 'prompt')
    }, 6000)
    const never = (await invokeFromPage(page, 'passwords.promptNever')) as CommandResponse
    expect(never.ok).toBe(true)
    await waitFor(async () => (await view()).passwordsOverlay === null)

    await submitLogin('neveruser2', 'neverpass2')
    await new Promise((resolve) => setTimeout(resolve, 1800))
    expect((await view()).passwordsOverlay).toBeNull()
    listed = await listPasswords(page)
    expect(listed.entries).toHaveLength(2)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('passwords: password generator and two-step login', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await overrideAuth(app)
    await addPassword(page, server.url, 'alice', 'secret-1')
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/signup` })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].runtime.loaded && current.tabs[id].record.url.includes('/signup'))
    })
    const tabId = (await view()).activeTabId as string
    await execInTab(app, tabId, "document.getElementById('signup-username').value = 'newguy'")
    await clickTabElement(app, tabId, '#newpassword')
    await waitFor(async () => {
      const state = await view()
      const overlay = state.passwordsOverlay
      return Boolean(overlay && overlay.kind === 'menu' && overlay.menu.items.length === 1)
    })
    const menu = (await view()).passwordsOverlay
    expect(menu?.kind).toBe('menu')
    if (menu && menu.kind === 'menu') {
      expect(menu.menu.items[0].kind).toBe('generate')
    }
    await new Promise((resolve) => setTimeout(resolve, 150))
    await execInTab(
      app,
      tabId,
      "document.getElementById('newpassword').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))"
    )
    await waitFor(async () => {
      const values = await execInTab(
        app,
        tabId,
        "document.getElementById('newpassword').value + '|' + document.getElementById('confirm').value"
      )
      if (typeof values !== 'string') {
        return false
      }
      const [first, second] = values.split('|')
      return first.length === 20 && first === second
    })
    const generated = (await execInTab(app, tabId, "document.getElementById('newpassword').value")) as string
    await waitFor(async () => (await view()).passwordsOverlay === null)
    let listed = await listPasswords(page)
    expect(listed.entries.some((entry) => entry.username === 'newguy')).toBe(true)
    const savedEntry = listed.entries.find((entry) => entry.username === 'newguy')
    if (!savedEntry) {
      throw new Error('generated entry not saved')
    }
    const revealed = (await invokeFromPage(page, 'passwords.reveal', { id: savedEntry.id })) as CommandResponse
    expect(revealed.result).toBe(generated)

    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/two-step` })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].runtime.loaded && current.tabs[id].record.url.includes('/two-step'))
    })
    const twoStepTabId = (await view()).activeTabId as string
    await clickTabElement(app, twoStepTabId, '#step-username')
    await waitFor(async () => {
      const state = await view()
      const overlay = state.passwordsOverlay
      return Boolean(overlay && overlay.kind === 'menu')
    })
    const twoStepMenu = (await view()).passwordsOverlay
    if (!twoStepMenu || twoStepMenu.kind !== 'menu') {
      throw new Error('two step menu missing')
    }
    const aliceIndex = twoStepMenu.menu.items.findIndex((item) => item.label === 'alice')
    expect(aliceIndex).toBeGreaterThanOrEqual(0)
    const picked = (await invokeFromPage(page, 'passwords.uiPick', {
      index: aliceIndex,
      keyboard: true
    })) as CommandResponse
    expect(picked.ok).toBe(true)
    await waitFor(async () => (await execInTab(app, twoStepTabId, "document.getElementById('step-username').value")) === 'alice')
    await execInTab(app, twoStepTabId, "document.getElementById('step-submit').click()")
    await waitFor(async () => {
      const current = await view()
      return Boolean(
        current.tabs[twoStepTabId].record.url.includes('/two-step-password') &&
          current.tabs[twoStepTabId].runtime.loading === false
      )
    })
    await waitFor(async () => {
      const value = await execInTab(app, twoStepTabId, "document.getElementById('step-password').value")
      return value === 'secret-1'
    }, 6000)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('passwords: popup login windows use the same menu and save prompt', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await overrideAuth(app)
    await addPassword(page, server.url, 'alice', 'secret-1')
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/open-popup-login` })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].runtime.loaded && current.tabs[id].record.url.includes('/open-popup-login'))
    })
    const tabId = (await view()).activeTabId as string
    await execInTab(app, tabId, "document.getElementById('open-login-popup').click()")
    const popup = await waitForWindow(app, 'popup-login-page')
    await clickContentsElement(app, 'popup-login-page', '#password')
    await waitFor(async () => {
      const state = await view()
      const overlay = state.passwordsOverlay
      return Boolean(
        overlay && overlay.kind === 'menu' && overlay.menu.items.some((item) => item.kind === 'entry')
      )
    })
    const picked = (await invokeFromPage(page, 'passwords.uiPick', { index: 0, keyboard: true })) as CommandResponse
    expect(picked.ok).toBe(true)
    await waitFor(async () => {
      const values = await popup.evaluate(() => {
        const username = document.getElementById('username') as HTMLInputElement | null
        const password = document.getElementById('password') as HTMLInputElement | null
        if (!username || !password) {
          return ''
        }
        return `${username.value}|${password.value}`
      })
      return values === 'alice|secret-1'
    })
    await waitFor(async () => (await view()).passwordsOverlay === null)
    await popup.evaluate(() => {
      const username = document.getElementById('username') as HTMLInputElement | null
      const password = document.getElementById('password') as HTMLInputElement | null
      if (username && password) {
        username.value = 'popupuser'
        password.value = 'popuppass'
      }
      document.getElementById('submit')?.click()
    })
    await waitFor(async () => {
      const state = await view()
      const overlay = state.passwordsOverlay
      return Boolean(overlay && overlay.kind === 'prompt' && overlay.prompt.variant === 'save')
    }, 6000)
    const saved = (await invokeFromPage(page, 'passwords.promptSave', { username: 'popupuser' })) as CommandResponse
    expect(saved.ok).toBe(true)
    const listed = await listPasswords(page)
    expect(listed.entries.some((entry) => entry.username === 'popupuser')).toBe(true)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('passwords: trusted quick click works, programmatic focus opens nothing, prompt button click saves', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await overrideAuth(app)
    await addPassword(page, server.url, 'alice', 'secret-1')
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/login` })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].runtime.loaded && current.tabs[id].record.url.includes('/login'))
    })
    const tabId = (await view()).activeTabId as string
    const center = (await execInTab(
      app,
      tabId,
      `(() => { const r = document.getElementById('password').getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) } })()`
    )) as { x: number; y: number }
    await app.evaluate((electronModule, payload) => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as {
        getTabManager: () => { getWebContents: (id: string) => Electron.WebContents | null }
      }
      const wc = hook.getTabManager().getWebContents(payload.tabId)
      if (!wc) {
        return
      }
      wc.sendInputEvent({ type: 'mouseMove', x: payload.x, y: payload.y })
      wc.sendInputEvent({ type: 'mouseDown', x: payload.x, y: payload.y, button: 'left', clickCount: 1 })
      wc.sendInputEvent({ type: 'mouseUp', x: payload.x, y: payload.y, button: 'left', clickCount: 1 })
    }, { tabId, x: center.x, y: center.y })
    const clicked = await app.evaluate(async (electronModule) => {
      const deadline = Date.now() + 4000
      while (Date.now() < deadline) {
        const overlay = electronModule.webContents.getAllWebContents().find((wc) => wc.getURL().includes('/passwords/index.html'))
        if (overlay) {
          const rect = (await overlay.executeJavaScript(`(() => {
            const row = document.querySelector('.password-menu-row')
            if (!row) return null
            const r = row.getBoundingClientRect()
            return { x: r.x, y: r.y, width: r.width, height: r.height }
          })()`)) as { x: number; y: number; width: number; height: number } | null
          if (rect) {
            const x = Math.round(rect.x + rect.width / 2)
            const y = Math.round(rect.y + rect.height / 2)
            overlay.sendInputEvent({ type: 'mouseMove', x, y })
            overlay.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 })
            overlay.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 })
            return true
          }
        }
        await new Promise((resolve) => setTimeout(resolve, 10))
      }
      return false
    })
    expect(clicked).toBe(true)
    await waitFor(async () => {
      const values = await execInTab(
        app,
        tabId,
        "document.getElementById('username').value + '|' + document.getElementById('password').value"
      )
      return values === 'alice|secret-1'
    })

    await execInTab(app, tabId, `location.href = ${JSON.stringify(`${server.url}/login?again=1`)}`)
    await waitFor(async () => {
      const current = await view()
      return Boolean(
        current.tabs[tabId].runtime.loaded &&
          current.tabs[tabId].record.url.includes('again=1') &&
          current.tabs[tabId].runtime.loading === false
      )
    })
    await new Promise((resolve) => setTimeout(resolve, 700))
    await execInTab(app, tabId, "document.getElementById('password').focus()")
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect((await view()).passwordsOverlay).toBeNull()
    await clickTabElement(app, tabId, '#password')
    await waitFor(async () => {
      const state = await view()
      const overlay = state.passwordsOverlay
      return Boolean(overlay && overlay.kind === 'menu')
    })
    const applied = await app.evaluate(async (electronModule) => {
      const deadline = Date.now() + 3000
      let rect: { x: number; y: number; width: number; height: number } | null = null
      let overlay: Electron.WebContents | null = null
      while (Date.now() < deadline) {
        overlay = electronModule.webContents.getAllWebContents().find((wc) => wc.getURL().includes('/passwords/index.html')) ?? null
        if (overlay) {
          rect = (await overlay.executeJavaScript(`(() => {
            const row = document.querySelector('.password-menu-row')
            if (!row) return null
            const r = row.getBoundingClientRect()
            return { x: r.x, y: r.y, width: r.width, height: r.height }
          })()`)) as { x: number; y: number; width: number; height: number } | null
          if (rect) {
            break
          }
        }
        await new Promise((resolve) => setTimeout(resolve, 10))
      }
      if (!overlay || !rect) {
        return false
      }
      const x = Math.round(rect.x + rect.width / 2)
      const y = Math.round(rect.y + rect.height / 2)
      overlay.sendInputEvent({ type: 'mouseMove', x, y })
      overlay.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 })
      overlay.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 })
      return true
    })
    expect(applied).toBe(true)
    await waitFor(async () => {
      const values = await execInTab(
        app,
        tabId,
        "document.getElementById('username').value + '|' + document.getElementById('password').value"
      )
      return values === 'alice|secret-1'
    })
    await waitFor(async () => {
      const state = await view()
      return state.passwordsOverlay === null
    })

    await execInTab(app, tabId, `location.href = ${JSON.stringify(`${server.url}/login`)}`)
    await waitFor(async () => {
      const current = await view()
      return Boolean(current.tabs[tabId].runtime.loaded && current.tabs[tabId].record.url.endsWith('/login'))
    })
    await execInTab(
      app,
      tabId,
      `(() => { document.getElementById('username').value = 'bob'; document.getElementById('password').value = 'bobpass'; document.getElementById('submit').click(); return true })()`
    )
    await waitFor(async () => {
      const state = await view()
      const overlay = state.passwordsOverlay
      return Boolean(overlay && overlay.kind === 'prompt')
    }, 6000)
    const promptClicked = await app.evaluate(async (electronModule) => {
      const deadline = Date.now() + 3000
      let overlay: Electron.WebContents | null = null
      let rect: { x: number; y: number; width: number; height: number } | null = null
      while (Date.now() < deadline) {
        overlay = electronModule.webContents.getAllWebContents().find((wc) => wc.getURL().includes('/passwords/index.html')) ?? null
        if (overlay) {
          rect = (await overlay.executeJavaScript(`(() => {
            const button = document.querySelector('.password-prompt .ui-button-primary')
            if (!button) return null
            const r = button.getBoundingClientRect()
            return { x: r.x, y: r.y, width: r.width, height: r.height }
          })()`)) as { x: number; y: number; width: number; height: number } | null
          if (rect) {
            break
          }
        }
        await new Promise((resolve) => setTimeout(resolve, 10))
      }
      if (!overlay || !rect) {
        return false
      }
      const x = Math.round(rect.x + rect.width / 2)
      const y = Math.round(rect.y + rect.height / 2)
      overlay.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 })
      overlay.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 })
      return true
    })
    expect(promptClicked).toBe(true)
    await waitFor(async () => {
      const listed = await listPasswords(page)
      return listed.entries.some((entry) => entry.username === 'bob')
    })
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('passwords: private tab fills but never saves or records usage', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await overrideAuth(app)
    await addPassword(page, server.url, 'alice', 'secret-1')
    const before = (await listPasswords(page)).entries[0].lastUsedAt
    await invokeFromPage(page, 'private.newTab')
    await waitFor(async () => {
      const state = await view()
      return Boolean(state.newTab.open && state.newTab.mode === 'new' && state.newTab.private)
    })
    await invokeFromPage(page, 'navigation.openInSpace', {
      url: `${server.url}/login`,
      profileId: 'private'
    })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].record.profileId === 'private' && current.tabs[id].runtime.loaded)
    })
    const privateTabId = (await view()).activeTabId as string
    await clickTabElement(app, privateTabId, '#password')
    await waitFor(async () => {
      const state = await view()
      const overlay = state.passwordsOverlay
      return Boolean(overlay && overlay.kind === 'menu')
    })
    const picked = (await invokeFromPage(page, 'passwords.uiPick', { index: 0, keyboard: true })) as CommandResponse
    expect(picked.ok).toBe(true)
    await waitFor(async () => {
      const values = await execInTab(
        app,
        privateTabId,
        "document.getElementById('username').value + '|' + document.getElementById('password').value"
      )
      return values === 'alice|secret-1'
    })
    const after = (await listPasswords(page)).entries[0].lastUsedAt
    expect(after).toBe(before)

    await execInTab(
      app,
      privateTabId,
      `(() => {
        document.getElementById('username').value = 'other'
        document.getElementById('password').value = 'otherpass'
        document.getElementById('submit').click()
        return true
      })()`
    )
    await new Promise((resolve) => setTimeout(resolve, 1500))
    expect((await view()).passwordsOverlay).toBeNull()
    expect((await listPasswords(page)).entries).toHaveLength(1)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})
