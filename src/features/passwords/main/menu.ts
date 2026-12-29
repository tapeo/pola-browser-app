import type { WebContents } from 'electron'
import { isWebUrl } from '@/shared/common/url'
import { PASSWORDS_FILL_CHANNEL } from '../shared/channels'
import { sameSiteUrls, suggestEntries } from '../shared/match'
import {
  PENDING_CHOICE_TTL_MS,
  type PasswordFieldMessage,
  type PasswordFillMessage,
  type PasswordMenuKeyMessage
} from '../shared/types'
import { generatePassword } from './generator'
import { closeMenu, sendSession, syncOverlay } from './overlay-sync'
import { openPanelFromMenu, closePanel } from './panel'
import {
  bumpRevision,
  ensureVault,
  getVault,
  isActive,
  notify,
  runtime,
  type MenuItem
} from './runtime'
import { frameContextFor, sameFrame, type FrameContext } from './sites'

async function openMenu(
  frameCtx: FrameContext,
  message: PasswordFieldMessage,
  token: number
): Promise<void> {
  if (!isActive()) {
    return
  }
  const page = frameCtx.page
  const choice = runtime.pendingChoices.get(frameCtx.contents.id)
  if (
    choice &&
    (message.kind === 'password' || message.kind === 'login') &&
    message.hasPasswordField &&
    choice.expiresAt > Date.now() &&
    sameSiteUrls(choice.pageUrl, page.pageUrl)
  ) {
    runtime.pendingChoices.delete(frameCtx.contents.id)
    const payload: PasswordFillMessage = {
      mode: 'login',
      username: choice.username,
      password: choice.password
    }
    try {
      if (!frameCtx.frame.isDestroyed()) {
        frameCtx.frame.send(PASSWORDS_FILL_CHANNEL, payload)
      }
    } catch {}
    return
  }
  const current = await ensureVault()
  if (token !== runtime.fieldSeq || !current) {
    return
  }
  if (current.isCorrupted) {
    return
  }
  let items: MenuItem[] = []
  if (message.kind === 'new-password') {
    items = [{ kind: 'generate', password: generatePassword() }]
  } else {
    const suggested = suggestEntries(current.entries(), page.pageUrl)
    items = suggested.map((entry) => ({ kind: 'entry' as const, entry }))
    if (suggested.length > 0 || message.kind === 'password' || message.hasPasswordField) {
      items.push({ kind: 'search' })
    }
  }
  if (items.length === 0) {
    return
  }
  let selected = 0
  if (items.length === 1 && items[0].kind === 'search') {
    selected = -1
  }
  closeMenu(false)
  runtime.activeMenu = {
    contents: frameCtx.contents,
    contentsId: frameCtx.contents.id,
    frame: frameCtx.frame,
    page,
    rect: message.rect,
    kind: message.kind,
    hasPasswordField: message.hasPasswordField,
    usernameValue: message.usernameValue,
    items,
    selected
  }
  sendSession(frameCtx.frame, true, selected < 0)
  syncOverlay()
  notify()
}

export function handleFieldMessage(
  contents: WebContents,
  frame: Electron.WebFrameMain | null,
  message: PasswordFieldMessage
): void {
  if (!runtime.ctx || !isActive()) {
    return
  }
  const suppressUntil = runtime.fieldSuppressUntil.get(contents.id)
  if (suppressUntil !== undefined) {
    if (Date.now() < suppressUntil) {
      return
    }
    runtime.fieldSuppressUntil.delete(contents.id)
  }
  const frameCtx = frameContextFor(contents, frame, runtime.ctx)
  if (!frameCtx) {
    return
  }
  const token = ++runtime.fieldSeq
  void openMenu(frameCtx, message, token)
}

export function handleMenuKey(
  contents: WebContents,
  frame: Electron.WebFrameMain | null,
  message: PasswordMenuKeyMessage
): void {
  const menu = runtime.activeMenu
  if (!menu || !sameFrame(frame, menu.frame) || menu.contents.id !== contents.id) {
    return
  }
  if (message.key === 'Escape') {
    closeMenu(true)
    return
  }
  if (message.key === 'Enter') {
    void pickIndex(menu.selected, true)
    return
  }
  const count = menu.items.length
  if (count === 0) {
    return
  }
  let delta = 1
  if (message.key === 'ArrowUp') {
    delta = -1
  }
  let next = menu.selected + delta
  if (next < 0) {
    next = count - 1
  }
  if (next >= count) {
    next = 0
  }
  menu.selected = next
  sendSession(menu.frame, true, menu.selected < 0)
  notify()
}

export function handleDismiss(contents: WebContents, frame: Electron.WebFrameMain | null): void {
  const menu = runtime.activeMenu
  if (menu) {
    if (menu.contents.id !== contents.id) {
      return
    }
    if (frame && !sameFrame(frame, menu.frame)) {
      return
    }
    closeMenu(false)
    return
  }
  const panel = runtime.activePanel
  if (!panel) {
    return
  }
  if (panel.contentsId !== contents.id) {
    return
  }
  if (frame && !sameFrame(frame, panel.frame)) {
    return
  }
  closePanel(false)
}

export async function pickIndex(index: number, _keyboard: boolean): Promise<boolean> {
  const menu = runtime.activeMenu
  if (!menu || !runtime.ctx) {
    return false
  }
  const item = menu.items[index]
  if (!item) {
    return false
  }
  let frameValid = false
  try {
    frameValid = !menu.frame.isDestroyed() && isWebUrl(menu.frame.url)
  } catch {
    frameValid = false
  }
  if (!frameValid) {
    closeMenu(false)
    return false
  }
  let pageValid = false
  try {
    pageValid = sameSiteUrls(menu.page.pageUrl, menu.frame.url)
  } catch {
    pageValid = false
  }
  if (!pageValid) {
    closeMenu(false)
    return false
  }
  if (item.kind === 'search') {
    return openPanelFromMenu(menu)
  }
  let payload: PasswordFillMessage
  if (item.kind === 'generate') {
    payload = { mode: 'new-password', password: item.password }
    try {
      const current = await ensureVault()
      if (current && !current.isCorrupted) {
        let profileId: string | null = menu.page.profileId
        if (menu.page.privateBrowsing) {
          profileId = null
        }
        await current.saveLogin({
          site: menu.page.site,
          url: menu.page.origin,
          username: menu.usernameValue,
          password: item.password,
          profileId,
          secured: menu.page.secured
        })
        bumpRevision()
      }
    } catch (error) {
      runtime.ctx?.log(`password save failed: ${String(error)}`)
    }
  } else {
    payload = { mode: 'login', username: item.entry.username, password: item.entry.password }
    if (!menu.page.privateBrowsing) {
      getVault().recordUsage(item.entry.id)
    }
    if (menu.kind === 'username' && !menu.hasPasswordField) {
      runtime.pendingChoices.set(menu.contentsId, {
        pageUrl: menu.page.pageUrl,
        username: item.entry.username,
        password: item.entry.password,
        expiresAt: Date.now() + PENDING_CHOICE_TTL_MS
      })
    }
  }
  try {
    if (!menu.frame.isDestroyed()) {
      menu.frame.send(PASSWORDS_FILL_CHANNEL, payload)
    }
  } catch {}
  closeMenu(true)
  return true
}

export function moveSelection(delta: number): boolean {
  const menu = runtime.activeMenu
  if (!menu) {
    return false
  }
  const count = menu.items.length
  if (count === 0) {
    return false
  }
  let next = menu.selected + delta
  while (next < 0) {
    next += count
  }
  menu.selected = next % count
  sendSession(menu.frame, true, menu.selected < 0)
  notify()
  return true
}

export async function uiPick(index: number | undefined, keyboard: boolean): Promise<boolean> {
  const menu = runtime.activeMenu
  if (!menu) {
    return false
  }
  let target = menu.selected
  if (index !== undefined) {
    target = index
  }
  return pickIndex(target, keyboard)
}

export function uiClose(): boolean {
  if (!runtime.activeMenu) {
    return false
  }
  closeMenu(true)
  return true
}
