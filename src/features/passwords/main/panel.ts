import { webContents, type WebContents } from 'electron'
import type { Rect } from '@/shared/common/types'
import { isWebUrl } from '@/shared/common/url'
import { openSettings } from '@/features/shell/main'
import { getTabManager } from '@/features/tabs/main'
import { PASSWORDS_FILL_CHANNEL } from '../shared/channels'
import { PENDING_CHOICE_TTL_MS } from '../shared/types'
import type { PasswordFieldKind, PasswordFillMessage } from '../shared/types'
import { suggestEntries, sameSiteUrls } from '../shared/match'
import { overlayContents } from './overlay'
import { dropActivePanel, sendSession, syncOverlay } from './overlay-sync'
import {
  ensureVault,
  getVault,
  notify,
  runtime,
  type ActiveMenu,
  type ActivePanel
} from './runtime'
import { contextForContents, type PageContext } from './sites'

function panelFromMenu(menu: ActiveMenu): ActivePanel {
  return {
    contents: menu.contents,
    contentsId: menu.contentsId,
    frame: menu.frame,
    page: menu.page,
    rect: menu.rect,
    kind: menu.kind,
    hasPasswordField: menu.hasPasswordField,
    usernameValue: menu.usernameValue
  }
}

async function showPanel(panel: ActivePanel): Promise<boolean> {
  const context = runtime.ctx
  if (!context) {
    return false
  }
  const current = await ensureVault()
  if (!current || current.isCorrupted) {
    return false
  }
  if (runtime.activeMenu) {
    const menu = runtime.activeMenu
    runtime.activeMenu = null
    sendSession(menu.frame, false)
  }
  if (runtime.activePanel) {
    sendSession(runtime.activePanel.frame, false)
  }
  runtime.activePanel = panel
  sendSession(panel.frame, true, false)
  syncOverlay()
  notify()
  const overlay = overlayContents()
  if (overlay) {
    overlay.focus()
  }
  return true
}

export async function openPanelFromMenu(menu: ActiveMenu): Promise<boolean> {
  return showPanel(panelFromMenu(menu))
}

export async function openPanelFromField(input: {
  contents: WebContents
  frame: Electron.WebFrameMain
  page: PageContext
  kind: PasswordFieldKind
  rect: Rect
  hasPasswordField: boolean
  usernameValue: string
}): Promise<boolean> {
  return showPanel({
    contents: input.contents,
    contentsId: input.contents.id,
    frame: input.frame,
    page: input.page,
    rect: input.rect,
    kind: input.kind,
    hasPasswordField: input.hasPasswordField,
    usernameValue: input.usernameValue
  })
}

export async function openPanelFromShortcut(): Promise<boolean> {
  const context = runtime.ctx
  if (!context) {
    return false
  }
  if (runtime.activePanel) {
    const overlay = overlayContents()
    if (overlay) {
      overlay.focus()
    }
    return true
  }
  const focused = webContents.getFocusedWebContents()
  let contents: WebContents | null = null
  let page: PageContext | null = null
  if (focused && !focused.isDestroyed()) {
    page = contextForContents(focused, context)
    if (page) {
      contents = focused
    }
  }
  if (!contents) {
    const active = getTabManager().getActiveWebContents()
    if (active && !active.isDestroyed()) {
      page = contextForContents(active, context)
      if (page) {
        contents = active
      }
    }
  }
  if (!contents || !page) {
    return false
  }
  let frame: Electron.WebFrameMain
  try {
    frame = contents.mainFrame
  } catch {
    return false
  }
  if (frame.isDestroyed()) {
    return false
  }
  const info = runtime.fieldsInfo.get(contents.id)
  let hasPasswordField = false
  if (info) {
    hasPasswordField = info.hasPasswordField
  }
  return showPanel({
    contents,
    contentsId: contents.id,
    frame,
    page,
    rect: null,
    kind: null,
    hasPasswordField,
    usernameValue: ''
  })
}

export function closePanel(focusPage: boolean): void {
  const panel = runtime.activePanel
  if (!panel) {
    return
  }
  dropActivePanel()
  if (focusPage && !panel.contents.isDestroyed()) {
    runtime.fieldSuppressUntil.set(panel.contentsId, Date.now() + 400)
    try {
      panel.contents.focus()
    } catch {}
  }
  syncOverlay()
  notify()
}

export async function panelFill(id: string): Promise<boolean> {
  const panel = runtime.activePanel
  if (!panel || !runtime.ctx) {
    return false
  }
  const current = await ensureVault()
  if (!current || current.isCorrupted) {
    closePanel(false)
    return false
  }
  const page = contextForContents(panel.contents, runtime.ctx)
  if (!page) {
    closePanel(false)
    return false
  }
  panel.page = page
  const suggested = suggestEntries(current.entries(), page.pageUrl)
  const entry = suggested.find((item) => item.id === id)
  if (!entry) {
    return false
  }
  let frameValid = false
  try {
    frameValid = !panel.frame.isDestroyed() && isWebUrl(panel.frame.url)
  } catch {
    frameValid = false
  }
  if (!frameValid) {
    closePanel(false)
    return false
  }
  let pageValid = false
  try {
    pageValid = sameSiteUrls(panel.page.pageUrl, panel.frame.url)
  } catch {
    pageValid = false
  }
  if (!pageValid) {
    closePanel(false)
    return false
  }
  if (!panel.page.privateBrowsing) {
    getVault().recordUsage(entry.id)
  }
  if (panel.kind === 'username' && !panel.hasPasswordField) {
    runtime.pendingChoices.set(panel.contentsId, {
      pageUrl: panel.page.pageUrl,
      username: entry.username,
      password: entry.password,
      expiresAt: Date.now() + PENDING_CHOICE_TTL_MS
    })
  }
  const payload: PasswordFillMessage = {
    mode: 'login',
    username: entry.username,
    password: entry.password
  }
  try {
    if (!panel.frame.isDestroyed()) {
      panel.frame.send(PASSWORDS_FILL_CHANNEL, payload)
    }
  } catch {}
  closePanel(true)
  return true
}

export function panelAdd(): boolean {
  const panel = runtime.activePanel
  if (!panel) {
    return false
  }
  runtime.addSite = panel.page.site
  closePanel(false)
  openSettings('passwords')
  return true
}

export function panelManage(): boolean {
  if (!runtime.activePanel) {
    return false
  }
  closePanel(false)
  openSettings('passwords')
  return true
}

export function consumeAddSite(): boolean {
  if (runtime.addSite === null) {
    return false
  }
  runtime.addSite = null
  notify()
  return true
}
