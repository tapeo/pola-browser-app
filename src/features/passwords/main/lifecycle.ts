import { app, webContents, type WebContents } from 'electron'
import type { FeatureContext } from '@/shared/main/feature'
import type { SliceHandle } from '@/shared/main/store'
import { isAsyncSecureStorageAvailable } from '@/shared/main/secure-storage'
import { sameSiteUrls } from '../shared/match'
import { clearPendingLogin, navigationDelayMs, scheduleLoginCheck } from './login'
import { destroyOverlay, hideOverlay, setupOverlayHost } from './overlay'
import { closeMenu, removePrompt, sendSession, syncOverlay } from './overlay-sync'
import { initialSupported, notify, runtime, type PasswordsSettings } from './runtime'
import { bindPopupProfiles, forgetPopupProfile } from './sites'

export function initService(context: FeatureContext, handle: SliceHandle<PasswordsSettings>): void {
  runtime.ctx = context
  runtime.settingsHandle = handle
  initialSupported()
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
    if (runtime.prompts.has(contentsId)) {
      removePrompt(contentsId)
    }
    const choice = runtime.pendingChoices.get(contentsId)
    if (choice && !sameSiteUrls(choice.pageUrl, event.url)) {
      runtime.pendingChoices.delete(contentsId)
    }
  })
  contents.on('did-navigate', (_event, url) => {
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

function onMainNavigation(contents: WebContents, _url: string): void {
  const contentsId = contents.id
  if (runtime.activeMenu && runtime.activeMenu.contentsId === contentsId) {
    closeMenu(false)
  }
  if (runtime.prompts.has(contentsId)) {
    removePrompt(contentsId)
  }
  const pending = runtime.pendingLogins.get(contentsId)
  if (pending) {
    scheduleLoginCheck(pending, navigationDelayMs())
  }
}

function cleanupContents(contentsId: number): void {
  if (runtime.activeMenu && runtime.activeMenu.contentsId === contentsId) {
    runtime.activeMenu = null
    hideOverlay()
  }
  clearPendingLogin(contentsId)
  runtime.pendingChoices.delete(contentsId)
  runtime.contextTargets.delete(contentsId)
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
  runtime.contextTargets.clear()
  runtime.prompts.clear()
  if (runtime.activeMenu) {
    sendSession(runtime.activeMenu.frame, false)
    runtime.activeMenu = null
  }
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
