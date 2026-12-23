import { BrowserWindow, type WebContents } from 'electron'
import type { PasswordsOverlayView } from '@/shared/common/types'
import { t } from '@/shared/main/i18n'
import { getMainWindow } from '@/features/shell/main'
import { getTabManagerForWindow } from '@/features/tabs/main'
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

export function selectPrompt(): SavePrompt | null {
  const focused = BrowserWindow.getFocusedWindow()
  const alive = focused && !focused.isDestroyed() ? focused : null
  // Windows without tabs (settings and other auxiliary windows) have no manager: only their prompts count.
  const manager = alive ? getTabManagerForWindow(alive.id) : null
  if (alive) {
    if (alive === getMainWindow()) {
      const active = manager?.getActiveWebContents()
      if (active) {
        const prompt = runtime.prompts.get(active.id)
        if (prompt) {
          return prompt
        }
      }
    } else {
      const prompt = runtime.prompts.get(alive.webContents.id)
      if (prompt) {
        return prompt
      }
    }
  }
  const active = manager?.getActiveWebContents()
  if (active) {
    const prompt = runtime.prompts.get(active.id)
    if (prompt) {
      return prompt
    }
  }
  for (const prompt of runtime.prompts.values()) {
    return prompt
  }
  return null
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
    prompt: { variant: prompt.variant, site: prompt.site, username: prompt.username }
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
  if (prompt.contents.isDestroyed()) {
    removePrompt(prompt.contentsId)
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
