import { BrowserWindow, type WebContents } from 'electron'
import type { PasswordsOverlayView } from '@/shared/common/types'
import { t } from '@/shared/main/i18n'
import { getMainWindow } from '@/features/shell/main'
import { withOwnerTab } from '@/features/tabs/main'
import { menuBounds, promptBounds } from '../shared/bounds'
import { PASSWORDS_SESSION_CHANNEL } from '../shared/channels'
import { hideOverlay, showOverlay } from './overlay'
import { runtime, type ActiveMenu, type SavePrompt } from './runtime'
import { contextForContents } from './sites'

function menuViewState(menu: ActiveMenu): PasswordsOverlayView {
  const items = menu.items.map((item) => {
    if (item.kind === 'generate') {
      return { id: 'generate', label: t('Use strong password'), detail: '', kind: 'generate' as const }
    }
    let label = item.entry.username
    if (!label) {
      label = t('No username')
    }
    return { id: item.entry.id, label, detail: '', kind: 'entry' as const }
  })
  return { kind: 'menu', menu: { items, selected: menu.selected } }
}

function windowShowingPrompt(prompt: SavePrompt): BrowserWindow | null {
  const tab = withOwnerTab(prompt.contentsId, (manager, tabId) => {
    const shown = [manager.getActiveTabId(), manager.getDockedTabId(), manager.getActivePreviewId()]
    if (!shown.includes(tabId)) {
      return { window: null }
    }
    return { window: getMainWindow() }
  })
  if (tab) {
    return tab.window
  }
  if (prompt.contents.isDestroyed()) {
    return null
  }
  return BrowserWindow.fromWebContents(prompt.contents)
}

export function selectPrompt(): SavePrompt | null {
  const focused = BrowserWindow.getFocusedWindow()
  let fallback: SavePrompt | null = null
  for (const prompt of runtime.prompts.values()) {
    const window = windowShowingPrompt(prompt)
    if (!window || window.isDestroyed()) {
      continue
    }
    if (window === focused) {
      return prompt
    }
    fallback ??= prompt
  }
  return fallback
}

export function promptById(id: number | undefined): SavePrompt | null {
  if (id === undefined) {
    return selectPrompt()
  }
  return [...runtime.prompts.values()].find((prompt) => prompt.id === id) ?? null
}

export function passwordsOverlayViewState(): PasswordsOverlayView | null {
  if (runtime.activeMenu) {
    return menuViewState(runtime.activeMenu)
  }
  const prompt = selectPrompt()
  if (!prompt) {
    return null
  }
  return {
    kind: 'prompt',
    prompt: { id: prompt.id, variant: prompt.variant, site: prompt.site, username: prompt.username }
  }
}

function zoomFactor(contents: WebContents): number {
  try {
    return contents.getZoomFactor()
  } catch {
    return 1
  }
}

export function syncOverlay(): void {
  const context = runtime.ctx
  if (!context) {
    return
  }
  if (!runtime.supported || !runtime.settingsHandle?.get().enabled) {
    hideOverlay()
    return
  }
  const menu = runtime.activeMenu
  if (menu) {
    if (menu.contents.isDestroyed()) {
      closeMenu(false)
      return
    }
    const page = contextForContents(menu.contents, context)
    if (!page) {
      closeMenu(false)
      return
    }
    menu.page = page
    const zoom = zoomFactor(menu.contents)
    const anchor = {
      x: page.viewport.x + menu.rect.x * zoom,
      y: page.viewport.y + menu.rect.y * zoom,
      width: Math.max(1, menu.rect.width * zoom),
      height: Math.max(1, menu.rect.height * zoom)
    }
    showOverlay(page.window, menuBounds(anchor, page.viewport, menu.items.length))
    return
  }
  const prompt = selectPrompt()
  if (!prompt) {
    hideOverlay()
    return
  }
  const page = contextForContents(prompt.contents, context)
  if (!page) {
    hideOverlay()
    return
  }
  showOverlay(page.window, promptBounds(page.viewport))
}

export function sendSession(frame: Electron.WebFrameMain, open: boolean): void {
  try {
    if (!frame.isDestroyed()) {
      frame.send(PASSWORDS_SESSION_CHANNEL, { open })
    }
  } catch {}
}

export function closeMenu(focusPage: boolean): void {
  const menu = runtime.activeMenu
  if (!menu) {
    return
  }
  runtime.activeMenu = null
  sendSession(menu.frame, false)
  if (focusPage && !menu.contents.isDestroyed()) {
    runtime.fieldSuppressUntil.set(menu.contentsId, Date.now() + 400)
    try {
      menu.contents.focus()
    } catch {}
  }
  syncOverlay()
  runtime.ctx?.ui.notify()
}

export function removePrompt(contentsId: number): void {
  if (!runtime.prompts.has(contentsId)) {
    return
  }
  runtime.prompts.delete(contentsId)
  syncOverlay()
  runtime.ctx?.ui.notify()
}

export function clearPrompts(): void {
  if (runtime.prompts.size === 0) {
    return
  }
  runtime.prompts.clear()
  syncOverlay()
  runtime.ctx?.ui.notify()
}

export function refreshPrompt(): void {
  if (runtime.activeMenu || runtime.prompts.size === 0) {
    return
  }
  hideOverlay()
  syncOverlay()
  runtime.ctx?.ui.notify()
}
