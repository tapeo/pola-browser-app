import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import type { ViewState } from '../../src/shared/common/types'

async function launchMainPage(app: ElectronApplication): Promise<Page> {
  const deadline = Date.now() + 15000
  while (Date.now() < deadline) {
    const pages = app.windows()
    const sidebar = pages.find((candidate) => candidate.url().includes('/sidebar/index.html'))
    if (sidebar) {
      await sidebar.waitForLoadState('domcontentloaded')
      return sidebar
    }
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  throw new Error('waitFor: main sidebar page not found')
}

export interface LaunchedApp {
  app: ElectronApplication
  page: Page
  userDataDir: string
  view: () => Promise<ViewState>
}

export interface LaunchOptions {
  userDataDir?: string
  windows?: 'background' | 'visible'
  onboarding?: boolean
  motion?: boolean
  env?: Record<string, string>
}

function backgroundWindowsEnabled(options?: LaunchOptions): boolean {
  if (options?.windows === 'background') {
    return true
  }
  if (options?.windows === 'visible') {
    return false
  }
  return process.env.POLA_E2E_HEADED !== '1' && !process.env.PWDEBUG
}

// Playwright runs evaluated code through the inspector, which can interrupt `new URL()` halfway
// and leave it with another URL's offsets. Running the code in its own task avoids that.
export function deferEvaluate(app: ElectronApplication): ElectronApplication {
  const evaluate = app.evaluate.bind(app) as (fn: unknown, arg?: unknown) => Promise<unknown>
  const deferred = (fn: unknown, arg?: unknown): Promise<unknown> => {
    const source = `async (electron, arg) => {
      await new Promise((resolve) => setImmediate(resolve))
      return (${String(fn)})(electron, arg)
    }`
    return evaluate(Object.assign(() => undefined, { toString: () => source }), arg)
  }
  app.evaluate = deferred as ElectronApplication['evaluate']
  return app
}

const LOADING_BAR_WINDOW_TITLE = 'Pola loading bar'

// The loading bar is a hidden about:blank popup of the main window. Leave it out of window counts and URL checks so they still catch unexpected popups.
export function browserWindowUrls(app: ElectronApplication): Promise<string[]> {
  return app.evaluate((electronModule, title) => {
    return electronModule.BrowserWindow.getAllWindows()
      .filter((item) => item.getTitle() !== title)
      .map((item) => item.webContents.getURL())
  }, LOADING_BAR_WINDOW_TITLE)
}

export async function launchApp(options?: LaunchOptions): Promise<LaunchedApp> {
  const userDataDir = options?.userDataDir ?? fs.mkdtempSync(path.join(os.tmpdir(), 'pola-e2e-'))
  const projectRoot = path.resolve(__dirname, '../..')
  const background = backgroundWindowsEnabled(options)
  const args = ['.', '--autoplay-policy=no-user-gesture-required']
  if (background) {
    args.push(
      '--disable-renderer-backgrounding',
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows'
    )
  }
  let windowsMode: 'background' | 'visible'
  if (background) {
    windowsMode = 'background'
  } else {
    windowsMode = 'visible'
  }
  const app = await electron.launch({
    args,
    cwd: projectRoot,
    env: {
      ...process.env,
      POLA_SYNC_AUTH_URL: 'https://auth.invalid/api/oauth/google',
      ...(options?.env ?? {}),
      POLA_E2E: '1',
      POLA_E2E_WINDOWS: windowsMode,
      POLA_E2E_ONBOARDING: options?.onboarding === true ? '1' : '0',
      POLA_E2E_MOTION: options?.motion === true ? '1' : '0',
      POLA_USER_DATA: userDataDir,
      ELECTRON_ENABLE_LOGGING: '0'
    }
  })
  deferEvaluate(app)
  const page = await launchMainPage(app)
  const view = async (): Promise<ViewState> => {
    return (await app.evaluate(() => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as { getView: () => ViewState }
      return hook.getView()
    })) as ViewState
  }
  try {
    await waitFor(async () => {
      const state = await view()
      return Boolean(state && state.ready)
    })
  } catch (error) {
    await app.close().catch(() => undefined)
    throw error
  }
  return { app, page, userDataDir, view }
}

export async function waitFor(check: () => Promise<boolean>, timeoutMs = 10000): Promise<void> {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    try {
      if (await check()) {
        return
      }
    } catch {
      // retry
    }
    await new Promise((resolve) => setTimeout(resolve, 120))
  }
  throw new Error('waitFor: condition not met')
}

export async function waitForWindow(app: ElectronApplication, urlPart: string, timeoutMs = 10000): Promise<Page> {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    const found = app.windows().find((candidate) => candidate.url().includes(urlPart))
    if (found) {
      await found.waitForLoadState('domcontentloaded')
      return found
    }
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error(`waitForWindow: no window matching ${urlPart}`)
}

export async function execInTab(app: ElectronApplication, tabId: string, code: string, userGesture = false): Promise<unknown> {
  return app.evaluate(
    async (_electron, payload: { tabId: string; code: string; userGesture: boolean }) => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as {
        getTabManager: () => { getWebContents: (tabId: string) => Electron.WebContents | null }
      }
      const wc = hook.getTabManager().getWebContents(payload.tabId)
      if (!wc) {
        return null
      }
      return wc.executeJavaScript(payload.code, payload.userGesture)
    },
    { tabId, code, userGesture }
  )
}

export async function elementCenter(app: ElectronApplication, tabId: string, selector: string): Promise<{ x: number; y: number }> {
  const rect = (await execInTab(
    app,
    tabId,
    `(() => {
      const element = document.querySelector(${JSON.stringify(selector)})
      if (!element) return null
      const rect = element.getBoundingClientRect()
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
    })()`
  )) as { x: number; y: number } | null
  if (!rect) {
    throw new Error(`element not found: ${selector}`)
  }
  return rect
}

export async function clickInTab(app: ElectronApplication, tabId: string, selector: string, modifiers = 0): Promise<void> {
  const point = await elementCenter(app, tabId, selector)
  await app.evaluate(
    async (_electron, payload: { tabId: string; x: number; y: number; modifiers: number }) => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as {
        getTabManager: () => { getWebContents: (tabId: string) => Electron.WebContents | null }
      }
      const webContents = hook.getTabManager().getWebContents(payload.tabId)
      if (!webContents) {
        return
      }
      webContents.focus()
      const x = Math.round(payload.x)
      const y = Math.round(payload.y)
      webContents.debugger.attach('1.3')
      try {
        await webContents.debugger.sendCommand('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
        for (const type of ['mousePressed', 'mouseReleased']) {
          await webContents.debugger.sendCommand('Input.dispatchMouseEvent', {
            type,
            x,
            y,
            button: 'left',
            clickCount: 1,
            modifiers: payload.modifiers
          })
        }
      } finally {
        webContents.debugger.detach()
      }
    },
    { tabId, x: point.x, y: point.y, modifiers }
  )
}

export async function invokeFromPage(page: Page, command: string, args?: unknown): Promise<unknown> {
  return page.evaluate(
    async (payload: { command: string; args?: unknown }) => {
      const result = await window.pola.invoke(payload.command, payload.args)
      return result
    },
    { command, args }
  )
}

export async function swipeTab(app: ElectronApplication, tabId: string, deltaX: number): Promise<void> {
  await app.evaluate(
    async (_electron, payload: { tabId: string; deltaX: number }) => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as {
        getTabManager: () => { getWebContents: (id: string) => Electron.WebContents | null }
      }
      const webContents = hook.getTabManager().getWebContents(payload.tabId)
      if (!webContents) {
        throw new Error('swipeTab: tab not found')
      }
      webContents.focus()
      for (let index = 0; index < 2; index += 1) {
        webContents.sendInputEvent({
          type: 'mouseWheel',
          x: 40,
          y: 40,
          deltaX: -payload.deltaX,
          deltaY: 0,
          hasPreciseScrollingDeltas: true,
          canScroll: true
        })
        await new Promise((resolve) => setTimeout(resolve, 30))
      }
    },
    { tabId, deltaX }
  )
}

export async function cleanupUserData(dir: string): Promise<void> {
  try {
    fs.rmSync(dir, { recursive: true, force: true })
  } catch {
    return
  }
}

export interface KeySpec {
  keyCode: string
  modifiers?: ('meta' | 'control' | 'alt' | 'shift')[]
}

export async function pressKey(app: ElectronApplication, spec: KeySpec): Promise<void> {
  await app.evaluate((electronModule, payload: KeySpec) => {
    const focused = electronModule.webContents.getFocusedWebContents()
    let target = focused
    if (!target || target.isDestroyed()) {
      const sidebar = electronModule.BrowserWindow.getAllWindows().find((item) =>
        item.webContents.getURL().includes('/sidebar/index.html')
      )
      target = sidebar?.webContents ?? null
    }
    if (!target) {
      throw new Error('sidebar window not found')
    }
    const modifiers = payload.modifiers ?? []
    target.sendInputEvent({ type: 'keyDown', keyCode: payload.keyCode, modifiers })
    target.sendInputEvent({ type: 'keyUp', keyCode: payload.keyCode, modifiers })
  }, spec)
  await new Promise((resolve) => setTimeout(resolve, 120))
}


export async function newTabWebContentsId(app: ElectronApplication): Promise<number | null> {
  return app.evaluate((electronModule) => {
    const found = electronModule.webContents.getAllWebContents().find((contents) => contents.getURL().includes('/newtab/index.html'))
    return found ? found.id : null
  })
}

export async function execInNewTab(app: ElectronApplication, code: string): Promise<unknown> {
  return app.evaluate(async (electronModule, script: string) => {
    const found = electronModule.webContents.getAllWebContents().find((contents) => contents.getURL().includes('/newtab/index.html'))
    if (!found) {
      return null
    }
    return found.executeJavaScript(script, true)
  }, code)
}

export async function execInTabDrop(app: ElectronApplication, code: string): Promise<unknown> {
  return app.evaluate(async (electronModule, script: string) => {
    const found = electronModule.webContents.getAllWebContents().find((contents) => contents.getURL().includes('/tabdrop/index.html'))
    if (!found) {
      return null
    }
    return found.executeJavaScript(script, true)
  }, code)
}

export async function submitNewTabPanel(app: ElectronApplication, url: string): Promise<void> {
  await app.evaluate(
    async (electronModule, target: string) => {
      const found = electronModule.webContents.getAllWebContents().find((contents) => contents.getURL().includes('/newtab/index.html'))
      if (!found) {
        throw new Error('new tab panel not found')
      }
      const deadline = Date.now() + 5000
      while (Date.now() < deadline) {
        const done = await found.executeJavaScript(
          `(() => {
            const input = document.querySelector('.new-tab-input')
            if (!input) return false
            const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
            setter.call(input, ${JSON.stringify(target)})
            input.dispatchEvent(new Event('input', { bubbles: true }))
            input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
            return true
          })()`,
          true
        )
        if (done) {
          return
        }
        await new Promise((resolve) => setTimeout(resolve, 100))
      }
      throw new Error('new tab panel input not ready')
    },
    url
  )
}

export async function pressEscapeInNewTabPanel(app: ElectronApplication): Promise<void> {
  await waitFor(async () => {
    const ready = await execInNewTab(
      app,
      `(() => {
        const input = document.querySelector('.new-tab-input')
        return Boolean(input && document.activeElement === input)
      })()`
    )
    return ready === true
  })
  await execInNewTab(
    app,
    `(() => {
      const input = document.querySelector('.new-tab-input')
      if (!input) return false
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      return true
    })()`
  )
}
