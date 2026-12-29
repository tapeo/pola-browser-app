import { BrowserWindow, type WebContents } from 'electron'
import type { PasswordsOverlayView, Rect } from '@/shared/common/types'
import { t } from '@/shared/main/i18n'
import { getMainWindow } from '@/features/shell/main'
import { withOwnerTab } from '@/features/tabs/main'
import { menuBounds, panelBounds, promptBounds } from '../shared/bounds'
import { suggestEntries } from '../shared/match'
import { PASSWORDS_SESSION_CHANNEL } from '../shared/channels'
import { hideOverlay, showOverlay } from './overlay'
import { runtime, type ActiveMenu, type ActivePanel, type SavePrompt } from './runtime'
import { contextForContents } from './sites'

function menuViewState(menu: ActiveMenu): PasswordsOverlayView {
  const items = menu.items.map((item) => {
    if (item.kind === 'generate') {
      return { id: 'generate', label: t('Use strong password'), detail: '', kind: 'generate' as const }
    }
    if (item.kind === 'search') {
      return { id: 'search', label: t('Search all passwords…'), detail: '', kind: 'search' as const }
    }
    let label = item.entry.username
    if (!label) {
      label = t('No username')
    }
    return { id: item.entry.id, label, detail: '', kind: 'entry' as const }
  })
  return { kind: 'menu', menu: { items, selected: menu.selected } }
}

function panelViewState(panel: ActivePanel): PasswordsOverlayView {
  const entries = runtime.vault ? runtime.vault.entries() : []
  const suggested = suggestEntries(entries, panel.page.pageUrl)
  const suggestedIds = new Set(suggested.map((entry) => entry.id))
  const remaining = entries.filter((entry) => !suggestedIds.has(entry.id))
  remaining.sort((left, right) => {
    if (left.site !== right.site) {
      return left.site.localeCompare(right.site)
    }
    return left.username.localeCompare(right.username)
  })
  let canFill = false
  if (panel.kind === null) {
    canFill = panel.hasPasswordField
  } else {
    canFill = true
  }
  const items = [...suggested, ...remaining].map((entry) => {
    let siteMatch = false
    if (suggestedIds.has(entry.id)) {
      siteMatch = true
    }
    let fillable = false
    if (canFill && siteMatch) {
      fillable = true
    }
    return {
      id: entry.id,
      site: entry.site,
      username: entry.username,
      siteMatch,
      fillable
    }
  })
  return { kind: 'panel', panel: { site: panel.page.site, entries: items } }
}

function windowShowingContents(contentsId: number, contents: WebContents): BrowserWindow | null {
  const tab = withOwnerTab(contentsId, (manager, tabId) => {
    const shown = [manager.getActiveTabId(), manager.getDockedTabId(), manager.getActivePreviewId()]
    if (!shown.includes(tabId)) {
      return { window: null }
    }
    return { window: getMainWindow() }
  })
  if (tab) {
    return tab.window
  }
  if (contents.isDestroyed()) {
    return null
  }
  return BrowserWindow.fromWebContents(contents)
}

function windowShowingPrompt(prompt: SavePrompt): BrowserWindow | null {
  return windowShowingContents(prompt.contentsId, prompt.contents)
}

function windowShowingPanel(panel: ActivePanel): BrowserWindow | null {
  return windowShowingContents(panel.contentsId, panel.contents)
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
  if (runtime.activePanel) {
    return panelViewState(runtime.activePanel)
  }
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
  if (!runtime.supported) {
    hideOverlay()
    return
  }
  const panel = runtime.activePanel
  if (panel) {
    const page = contextForContents(panel.contents, context)
    if (!page || !windowShowingPanel(panel)) {
      dropActivePanel()
      runtime.ctx?.ui.notify()
    } else {
      panel.page = page
      const zoom = zoomFactor(panel.contents)
      let anchor: Rect | null = null
      if (panel.rect) {
        anchor = {
          x: page.viewport.x + panel.rect.x * zoom,
          y: page.viewport.y + panel.rect.y * zoom,
          width: Math.max(1, panel.rect.width * zoom),
          height: Math.max(1, panel.rect.height * zoom)
        }
      }
      const entries = runtime.vault ? runtime.vault.entries() : []
      const rows = suggestEntries(entries, page.pageUrl).length
      showOverlay(page.window, panelBounds(page.viewport, anchor, rows))
      return
    }
  }
  if (!runtime.settingsHandle?.get().enabled) {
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

export function sendSession(frame: Electron.WebFrameMain, open: boolean, enterPasses = false): void {
  try {
    if (!frame.isDestroyed()) {
      frame.send(PASSWORDS_SESSION_CHANNEL, { open, enterPasses })
    }
  } catch {}
}

export function dropActivePanel(): void {
  const panel = runtime.activePanel
  if (!panel) {
    return
  }
  runtime.activePanel = null
  sendSession(panel.frame, false)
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
  if (runtime.activePanel) {
    syncOverlay()
    return
  }
  if (runtime.activeMenu || runtime.prompts.size === 0) {
    return
  }
  hideOverlay()
  syncOverlay()
  runtime.ctx?.ui.notify()
}
