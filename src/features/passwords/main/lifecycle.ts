import { app, webContents, type WebContents } from 'electron'
import type { FeatureContext } from '@/shared/main/feature'
import type { SliceHandle } from '@/shared/main/store'
import { isAsyncSecureStorageAvailable } from '@/shared/main/secure-storage'
import { hostnameOfUrl, sameSiteUrls } from '../shared/match'
import { promptNavigation } from '../shared/prompt-lifetime'
import { clearPendingLogin, navigationDelayMs, scheduleLoginCheck } from './login'
import { destroyOverlay, hideOverlay, setupOverlayHost } from './overlay'
import { closeMenu, dropActivePanel, refreshPrompt, removePrompt, sendSession, syncOverlay } from './overlay-sync'
import { closePanel } from './panel'
import { initialSupported, notify, runtime, type PasswordsSettings } from './runtime'
import { bindPopupProfiles, forgetPopupProfile } from './sites'

const PROMPT_VIEW_EVENTS = [
  'tab.activated',
  'tab.docked',
  'tab.undocked',
  'active-tab-changed',
  'link-preview.changed'
]

export function initService(context: FeatureContext, handle: SliceHandle<PasswordsSettings>): void {
  runtime.ctx = context
  runtime.settingsHandle = handle
  initialSupported()
  for (const event of PROMPT_VIEW_EVENTS) {
    context.events.on(event, refreshPrompt)
  }
  setupOverlayHost({
    onOverlayLost: () => {
      runtime.activeMenu = null
      hideOverlay()
      context.ui.notify()
    },
    onWindowGeometryChanged: () => {
      syncOverlay()
    }
  })
}

export async function refreshSupported(): Promise<void> {
  const next = await isAsyncSecureStorageAvailable()
  if (next === runtime.supported) {
    return
  }
  runtime.supported = next
  if (!next) {
    closeMenu(false)
    closePanel(false)
    runtime.prompts.clear()
    hideOverlay()
  }
  notify()
}

export function configurePasswords(): void {
  bindPopupProfiles()
  app.on('web-contents-created', (_event, contents) => {
    watchContents(contents)
  })
  app.on('browser-window-focus', () => {
    syncOverlay()
  })
  for (const contents of webContents.getAllWebContents()) {
    watchContents(contents)
  }
  void refreshSupported()
  syncOverlay()
}

function watchContents(contents: WebContents): void {
  if (runtime.watchedContents.has(contents)) {
    return
  }
  runtime.watchedContents.add(contents)
  const contentsId = contents.id
  contents.on('did-start-navigation', (event) => {
    if (!event.isMainFrame || event.isSameDocument) {
      return
    }
    if (runtime.activeMenu && runtime.activeMenu.contentsId === contentsId) {
      closeMenu(false)
    }
    if (runtime.activePanel && runtime.activePanel.contentsId === contentsId) {
      closePanel(false)
    }
    const choice = runtime.pendingChoices.get(contentsId)
    if (choice && !sameSiteUrls(choice.pageUrl, event.url)) {
      runtime.pendingChoices.delete(contentsId)
    }
  })
  contents.on('did-navigate', (_event, url) => {
    const pending = runtime.pendingLogins.get(contentsId)
    if (pending && hostnameOfUrl(url)) {
      pending.fullLoad = true
    }
    movePrompt(contentsId, url)
    onMainNavigation(contents, url)
  })
  contents.on('did-navigate-in-page', (_event, url, isMainFrame) => {
    if (isMainFrame) {
      onMainNavigation(contents, url)
    }
  })
  contents.on('did-finish-load', () => {
    const pending = runtime.pendingLogins.get(contentsId)
    if (pending) {
      scheduleLoginCheck(pending, navigationDelayMs())
    }
  })
  contents.on('destroyed', () => {
    cleanupContents(contentsId)
  })
  contents.on('render-process-gone', () => {
    cleanupContents(contentsId)
  })
}

function movePrompt(contentsId: number, url: string): void {
  const prompt = runtime.prompts.get(contentsId)
  if (!prompt) {
    return
  }
  const navigation = promptNavigation(prompt, url, Date.now())
  if (navigation === 'close') {
    removePrompt(contentsId)
  } else if (navigation === 'move') {
    prompt.landingUrl = url
  }
}

function onMainNavigation(contents: WebContents, url: string): void {
  const contentsId = contents.id
  if (runtime.activeMenu && runtime.activeMenu.contentsId === contentsId) {
    closeMenu(false)
  }
  if (runtime.activePanel && runtime.activePanel.contentsId === contentsId) {
    closePanel(false)
  }
  if (runtime.prompts.size > 0) {
    syncOverlay()
  }
  const pending = runtime.pendingLogins.get(contentsId)
  if (pending) {
    if (hostnameOfUrl(url)) {
      pending.reachedUrl = url
    }
    scheduleLoginCheck(pending, navigationDelayMs())
  }
}

function cleanupContents(contentsId: number): void {
  if (runtime.activeMenu && runtime.activeMenu.contentsId === contentsId) {
    runtime.activeMenu = null
    hideOverlay()
  }
  if (runtime.activePanel && runtime.activePanel.contentsId === contentsId) {
    dropActivePanel()
    hideOverlay()
  }
  clearPendingLogin(contentsId)
  runtime.pendingChoices.delete(contentsId)
  runtime.usernames.delete(contentsId)
  runtime.contextTargets.delete(contentsId)
  runtime.fieldsInfo.delete(contentsId)
  runtime.fieldSuppressUntil.delete(contentsId)
  forgetPopupProfile(contentsId)
  if (runtime.prompts.has(contentsId)) {
    runtime.prompts.delete(contentsId)
    syncOverlay()
  }
  notify()
}

export function stopService(): void {
  for (const pending of [...runtime.pendingLogins.values()]) {
    clearPendingLogin(pending.contentsId)
  }
  for (const waiter of runtime.pageInfoWaiters.values()) {
    clearTimeout(waiter.timer)
  }
  runtime.pageInfoWaiters.clear()
  runtime.pendingChoices.clear()
  runtime.usernames.clear()
  runtime.contextTargets.clear()
  runtime.fieldsInfo.clear()
  runtime.prompts.clear()
  runtime.addSite = null
  if (runtime.activeMenu) {
    sendSession(runtime.activeMenu.frame, false)
    runtime.activeMenu = null
  }
  dropActivePanel()
  destroyOverlay()
}

export async function flushVault(): Promise<void> {
  if (!runtime.vault) {
    return
  }
  try {
    await runtime.vault.flush()
  } catch {}
}
