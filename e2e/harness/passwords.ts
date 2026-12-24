import { expect } from '@playwright/test'
import type { ElectronApplication } from '@playwright/test'
import type { ViewState } from '../../src/shared/common/types'
import { execInTab, invokeFromPage, waitFor } from './app'
import type { LaunchedApp } from './app'

const DEEP_FIND = `const find = (root, selector) => {
  const direct = root.querySelector(selector)
  if (direct) return direct
  for (const element of root.querySelectorAll('*')) {
    if (element.shadowRoot) {
      const nested = find(element.shadowRoot, selector)
      if (nested) return nested
    }
  }
  return null
}`

export async function type(app: ElectronApplication, tabId: string, selector: string, value: string): Promise<void> {
  await execInTab(
    app,
    tabId,
    `(() => { ${DEEP_FIND}; const input = find(document, ${JSON.stringify(selector)}); input.focus(); input.value = ${JSON.stringify(value)}; return true })()`
  )
}

export async function click(app: ElectronApplication, tabId: string, selector: string): Promise<void> {
  const center = (await execInTab(
    app,
    tabId,
    `(() => { ${DEEP_FIND}; const rect = find(document, ${JSON.stringify(selector)}).getBoundingClientRect(); return { x: Math.round(rect.x + rect.width / 2), y: Math.round(rect.y + rect.height / 2) } })()`
  )) as { x: number; y: number }
  await app.evaluate((_electron, payload) => {
    const hook = (globalThis as Record<string, unknown>).__polaE2E as {
      getTabManager: () => { getWebContents: (id: string) => Electron.WebContents | null }
    }
    const contents = hook.getTabManager().getWebContents(payload.tabId)
    contents?.focus()
    contents?.sendInputEvent({ type: 'mouseDown', x: payload.x, y: payload.y, button: 'left', clickCount: 1 })
    contents?.sendInputEvent({ type: 'mouseUp', x: payload.x, y: payload.y, button: 'left', clickCount: 1 })
  }, { tabId, ...center })
}

export async function pressEnter(app: ElectronApplication, tabId: string): Promise<void> {
  await app.evaluate((_electron, id) => {
    const hook = (globalThis as Record<string, unknown>).__polaE2E as {
      getTabManager: () => { getWebContents: (tab: string) => Electron.WebContents | null }
    }
    const contents = hook.getTabManager().getWebContents(id)
    contents?.focus()
    contents?.sendInputEvent({ type: 'keyDown', keyCode: 'Enter' })
    contents?.sendInputEvent({ type: 'char', keyCode: 'Enter' })
    contents?.sendInputEvent({ type: 'keyUp', keyCode: 'Enter' })
  }, tabId)
}

export function pause(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}

export async function openPage(launched: LaunchedApp, url: string): Promise<string> {
  const { page, view } = launched
  await invokeFromPage(page, 'tabs.create', { url })
  await waitFor(async () => {
    const current = await view()
    const id = current.activeTabId
    return Boolean(id && current.tabs[id].runtime.loaded && current.tabs[id].record.url === url)
  })
  return (await view()).activeTabId as string
}

export async function expectNoPrompt(view: () => Promise<ViewState>, milliseconds: number): Promise<void> {
  await pause(milliseconds)
  expect((await view()).passwordsOverlay?.kind).not.toBe('prompt')
}

export async function fillBoth(app: ElectronApplication, tabId: string, username: string, password: string): Promise<void> {
  await type(app, tabId, username, 'alice')
  await type(app, tabId, password, 'secret-1')
}
