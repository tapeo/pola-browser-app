import fs from 'node:fs'
import path from 'node:path'
import { tmpdir } from 'node:os'
import { app, BrowserWindow, ipcMain } from 'electron'
import type { CommandResult, LayoutFrameEvent, UiEvent, ViewState } from '@/shared/common/types'
import { contentFrame } from '@/shared/common/contentFrame'
import { isBackgroundWindows } from '@/shared/main/background-windows'
import { CommandRegistry } from '@/shared/main/commands'
import { EventBus } from '@/shared/main/events'
import type { Feature, FeatureContext, UiChannel } from '@/shared/main/feature'
import { LayoutRegistry } from '@/shared/main/layout'
import { SiteSettingsRegistry } from '@/shared/main/site-settings'
import { Store } from '@/shared/main/store'
import { ViewRegistry } from '@/shared/main/view'
import { flushWindowsFile, initWindowsFile } from '@/shared/main/windows-file'
import { buildFeatures } from '@/app/main/features'
import { buildViewStateForWindow } from './view-state'
import { applyLocaleFromSettings, getCurrentWindowId, getLastFocusedWindow, getMainWindow, getRendererContents, getWindowById, getWindows, isAuxiliaryContent, isMainContent, isRendererContents, launchGlowPhase, restoreSecondaryWindows, runInContentsWindow, setContentsWindowResolver, windowForContents, withWindow } from '@/features/shell/main'
import { captureOpenUrls } from '@/features/default-browser/main'
import { cleanUserAgent } from '@/features/profiles/main'
import { findTabManagerByContentsId, getTabManager, getTabManagerForWindow, getTabsSlice, setFaviconCacheProvider } from '@/features/tabs/main'
import { getDialogCalls, setDialogStub } from '@/shared/main/dialogs'
import { clearSyncTestState, flushSyncBeforeQuit, setSyncAuthState, setSyncTransport } from '@/features/sync/main'
import { clearLicenseTestState, setLicenseTransport } from '@/features/license/main'
import {
  clearUpdaterTestState,
  setUpdaterCapabilityOverride,
  setUpdaterTransport
} from '@/features/updater/main'
import { setBrowserScopeResolver, setContentsWindowIdResolver } from '@/features/keybindings/main'
import { hasPictureInPicture } from '@/features/media/main'
import { registerDrmSchemePrivileges } from '@/features/drm/main'
import { getActiveTabId, getSpacesSlice, setTabPictureInPictureResolver } from '@/features/spaces/main'
import { faviconForUrl, setTabCandidatesProvider } from '@/features/suggestions/main'
import type { TabCandidate } from '@/features/suggestions/shared/types'
import { getWebAuthnMode, getWebAuthnReason } from '@/shared/main/web-authn-mode'
import { setPasswordsAuthOverride } from '@/features/passwords/main'
import { resolveRuntimeIdentity } from './runtime-paths'
import { t } from '@/shared/main/i18n'

const webAuthnSelfCheck = process.argv.includes('--webauthn-self-check')
const runtimeIdentity = resolveRuntimeIdentity({
  isPackaged: app.isPackaged,
  appDataDir: app.getPath('appData'),
  envUserData: process.env.POLA_USER_DATA,
  webAuthnSelfCheck,
  pid: process.pid,
  tempDir: tmpdir()
})

app.setName(runtimeIdentity.appName)
// Windows groups and shows notifications under this id; it is a no-op elsewhere.
app.setAppUserModelId(app.isPackaged ? 'com.polabrowser.pola' : 'com.polabrowser.pola.dev')
if (runtimeIdentity.userDataDir) {
  fs.mkdirSync(runtimeIdentity.userDataDir, { recursive: true })
  app.setPath('userData', runtimeIdentity.userDataDir)
  app.setPath('sessionData', runtimeIdentity.userDataDir)
}
app.userAgentFallback = cleanUserAgent()
if (isBackgroundWindows()) {
  app.dock?.hide()
}
if (!app.isPackaged && !webAuthnSelfCheck && process.env.POLA_E2E !== '1') {
  console.log(`[pola] ${runtimeIdentity.appName} userData: ${app.getPath('userData')}`)
}

const hasLock = webAuthnSelfCheck || app.requestSingleInstanceLock()
if (!hasLock) {
  app.quit()
}

async function bootstrap(): Promise<void> {
  registerDrmSchemePrivileges()
  await app.whenReady()
  if (process.platform === 'darwin' && !app.isPackaged && app.dock) {
    app.dock.setIcon(path.join(app.getAppPath(), 'resources', 'icon.png'))
  }
  const userDataDir = app.getPath('userData')
  initWindowsFile(userDataDir)
  const store = new Store({ dir: userDataDir })
  const commands = new CommandRegistry()
  commands.setWindowRunner((windowId, fn) => withWindow(windowId, () => fn()))
  const events = new EventBus()
  const layout = new LayoutRegistry()
  const view = new ViewRegistry()
  const siteSettings = new SiteSettingsRegistry()
  let broadcastTimer: ReturnType<typeof setTimeout> | null = null
  const lastSentByContents = new WeakMap<Electron.WebContents, string>()

  // The number is only a fallback: the window is resolved at every broadcast, because overlays move between windows.
  const viewSubscribers = new Map<Electron.WebContents, number>()
  // Timers inherit the window context of whoever scheduled them, so the window is always resolved here.
  // Auxiliary windows (Settings and similar) are not in the main window map, so liveness is checked on the BrowserWindow itself.
  const buildViewFor = (windowId: number): ViewState | null =>
    buildViewStateForWindow(windowId, {
      isLive: (id) => {
        const window = BrowserWindow.fromId(id)
        return Boolean(window && !window.isDestroyed())
      },
      dataWindow: (id) => getWindowById(id)?.id ?? getLastFocusedWindow()?.id ?? null,
      runInWindow: (id, fn) => withWindow(id, fn),
      build: () => view.build()
    })
  const broadcast = () => {
    if (viewSubscribers.size === 0) {
      return
    }
    const byWindow = new Map<number, Electron.WebContents[]>()
    for (const [contents, fallbackWindowId] of [...viewSubscribers]) {
      if (contents.isDestroyed()) {
        viewSubscribers.delete(contents)
        continue
      }
      const windowId = windowForContents(contents)?.id ?? fallbackWindowId
      const list = byWindow.get(windowId)
      if (list) {
        list.push(contents)
      } else {
        byWindow.set(windowId, [contents])
      }
    }
    for (const [windowId, subscribers] of byWindow) {
      const state = buildViewFor(windowId)
      if (!state) {
        continue
      }
      const serialized = JSON.stringify(state)
      for (const contents of subscribers) {
        if (contents.isDestroyed()) {
          viewSubscribers.delete(contents)
          continue
        }
        if (lastSentByContents.get(contents) === serialized) {
          continue
        }
        lastSentByContents.set(contents, serialized)
        contents.send('pola:view', state)
      }
    }
  }
  const requestBroadcast = () => {
    if (broadcastTimer) {
      return
    }
    broadcastTimer = setTimeout(() => {
      broadcastTimer = null
      try {
        broadcast()
      } catch (error) {
        console.error('[pola] view broadcast failed', error)
      }
    }, 30)
  }
  const ui: UiChannel = {
    notify: requestBroadcast,
    push: (event: UiEvent) => {
      const window = getMainWindow()
      if (window && !window.isDestroyed()) {
        window.webContents.send('pola:ui', event)
      }
      for (const contents of getRendererContents(getCurrentWindowId())) {
        if (!contents.isDestroyed()) {
          contents.send('pola:ui', event)
        }
      }
    }
  }
  const layoutWasAnimatingByWindow = new Map<number, boolean>()
  const lastFrameByWindow = new Map<number, LayoutFrameEvent>()
  const sameFrame = (left: LayoutFrameEvent, right: LayoutFrameEvent): boolean =>
    left.sidebarWidth === right.sidebarWidth &&
    left.targetSidebarWidth === right.targetSidebarWidth &&
    left.sidebarProgress === right.sidebarProgress &&
    left.sidebarAnimating === right.sidebarAnimating &&
    left.sidebarClosing === right.sidebarClosing &&
    left.rightWidth === right.rightWidth &&
    left.targetRightWidth === right.targetRightWidth &&
    left.rightProgress === right.rightProgress &&
    left.rightAnimating === right.rightAnimating &&
    left.rightClosing === right.rightClosing &&
    left.tabLeft === right.tabLeft &&
    left.tabRight === right.tabRight &&
    left.tabTop === right.tabTop &&
    left.tabBottom === right.tabBottom &&
    left.panelRight === right.panelRight &&
    left.panelGap === right.panelGap &&
    left.resizerLine === right.resizerLine &&
    left.sidebarInset === right.sidebarInset &&
    left.gutter === right.gutter &&
    left.contentRadius === right.contentRadius &&
    left.divider === right.divider
  layout.onChange(() => {
    const windowId = getCurrentWindowId()
    const snapshot = layout.compute()
    const geometry = contentFrame(snapshot)
    const frame: LayoutFrameEvent = {
      type: 'layout-frame',
      sidebarWidth: snapshot.sidebarWidth,
      targetSidebarWidth: snapshot.targetSidebarWidth,
      sidebarProgress: snapshot.sidebarProgress,
      sidebarAnimating: snapshot.sidebarAnimating,
      sidebarClosing: snapshot.sidebarClosing,
      rightWidth: snapshot.rightWidth,
      targetRightWidth: snapshot.targetRightWidth,
      rightProgress: snapshot.rightProgress,
      rightAnimating: snapshot.rightAnimating,
      rightClosing: snapshot.rightClosing,
      tabLeft: geometry.tabLeft,
      tabRight: geometry.tabRight,
      tabTop: geometry.tabTop,
      tabBottom: geometry.tabBottom,
      panelRight: geometry.panelRight,
      panelGap: geometry.panelGap,
      resizerLine: geometry.resizerLine,
      sidebarInset: geometry.sidebarInset,
      gutter: geometry.gutter,
      contentRadius: geometry.contentRadius,
      divider: snapshot.divider
    }
    const lastFrame = lastFrameByWindow.get(windowId) ?? null
    if (!lastFrame || !sameFrame(frame, lastFrame)) {
      lastFrameByWindow.set(windowId, frame)
      const window = getMainWindow()
      if (window && !window.isDestroyed() && window.id === windowId) {
        window.webContents.send('pola:ui', frame)
      }
    }
    const animating = snapshot.sidebarAnimating || snapshot.rightAnimating
    const wasAnimating = layoutWasAnimatingByWindow.get(windowId) ?? false
    if (wasAnimating && !animating) {
      requestBroadcast()
    }
    layoutWasAnimatingByWindow.set(windowId, animating)
  })
  const ctx: FeatureContext = {
    store,
    commands,
    events,
    layout,
    view,
    ui,
    siteSettings,
    log: (message: string) => console.log(`[pola] ${message}`),
    version: app.getVersion()
  }
  store.onChange((name) => {
    if (name === 'window' || name === 'permissions') {
      return
    }
    requestBroadcast()
  })
  view.setBase(() => ({
    ready: true,
    version: app.getVersion()
  } as Partial<ViewState>))

  const features: Feature[] = buildFeatures()
  for (const feature of features) {
    await feature.setup(ctx)
  }
  if (webAuthnSelfCheck) {
    console.log(JSON.stringify({ mode: getWebAuthnMode(), reason: getWebAuthnReason(), macOS: process.getSystemVersion() }))
    app.exit(0)
    return
  }
  store.load()
  applyLocaleFromSettings()
  const isTrustedCommandSender = (contents: Electron.WebContents): boolean => {
    if (isMainContent(contents) || isRendererContents(contents) || isAuxiliaryContent(contents)) {
      return true
    }
    return findTabManagerByContentsId(contents.id) !== null
  }
  ipcMain.handle('pola:command', async (event, payload: unknown): Promise<CommandResult> => {
    if (!isTrustedCommandSender(event.sender)) {
      return { ok: false, error: t('Invalid request') }
    }
    if (!payload || typeof payload !== 'object') {
      return { ok: false, error: t('Invalid request') }
    }
    const data = payload as { command?: unknown; args?: unknown }
    return runInContentsWindow(event.sender, () => commands.execute(String(data.command), data.args, { source: 'ui' }))
  })
  ipcMain.on('pola:view-ready', (event) => {
    const sender = event.sender
    const window = windowForContents(sender)
    const windowId = window?.id ?? getCurrentWindowId()
    viewSubscribers.set(sender, windowId)
    sender.once('destroyed', () => {
      viewSubscribers.delete(sender)
    })
    const state = buildViewFor(windowId)
    if (!state) {
      return
    }
    lastSentByContents.set(sender, JSON.stringify(state))
    sender.send('pola:view', state)
  })
  ipcMain.on('pola:view-unready', (event) => {
    viewSubscribers.delete(event.sender)
  })

  const deferredStarts: Feature[] = []
  for (const feature of features) {
    if (!feature.start) {
      continue
    }
    if (feature.deferred) {
      deferredStarts.push(feature)
      continue
    }
    await feature.start(ctx)
  }
  restoreSecondaryWindows(ctx)
  if (deferredStarts.length > 0) {
    setImmediate(() => {
      for (const feature of deferredStarts) {
        void Promise.resolve(feature.start?.(ctx)).catch((error) => {
          console.error(`[pola] deferred start failed: ${feature.name}`, error)
        })
      }
    })
  }
  let quitStarted = false
  const runGracefulShutdown = async (): Promise<void> => {
    if (quitStarted) {
      return
    }
    quitStarted = true
    layout.stopMotion()
    for (const feature of features) {
      if (feature.stop) {
        try {
          await feature.stop()
        } catch (error) {
          console.error(`[pola] feature stop failed: ${feature.name}`, error)
        }
      }
    }
    store.flush()
    flushWindowsFile()
    await flushSyncBeforeQuit().catch(() => undefined)
  }
  if (process.env.POLA_E2E === '1') {
    ;(globalThis as Record<string, unknown>).__polaE2E = {
      getView: () => view.build(),
      getViewForWindow: (windowId: number) => withWindow(windowId, () => view.build()),
      getWindows,
      getTabManager,
      getTabManagerForWindow,
      getMainWindow,
      launchGlowPhase,
      getUserData: () => app.getPath('userData'),
      setDialogStub,
      getDialogCalls,
      setSyncTransport,
      setSyncAuthState,
      clearSyncTestState,
      setLicenseTransport,
      clearLicenseTestState,
      setUpdaterTransport,
      setUpdaterCapabilityOverride,
      clearUpdaterTestState,
      setPasswordsAuthOverride
    }
  }
  setTabPictureInPictureResolver(hasPictureInPicture)
  setTabCandidatesProvider((profileId) => {
    const spaces = getSpacesSlice()
    const tabsSlice = getTabsSlice()
    const manager = getTabManager()
    const spacesById = new Map(spaces.spaces.map((space) => [space.id, space]))
    const tabs: TabCandidate[] = []
    for (const [tabId, record] of Object.entries(tabsSlice.tabs)) {
      const placement = spaces.placements[tabId]
      if (!placement || record.profileId !== profileId) {
        continue
      }
      const space = placement.kind === 'essential' ? undefined : spacesById.get(placement.spaceId ?? '')
      tabs.push({
        tabId,
        profileId: record.profileId,
        url: record.url,
        title: record.title,
        favicon: record.favicon,
        pinnedFavicon: record.pinnedFavicon,
        pinnedUrl: record.pinnedUrl,
        tabKind: placement.kind,
        spaceId: placement.kind === 'essential' ? null : placement.spaceId,
        spaceName: space ? space.name : '',
        spaceEmoji: space ? space.emoji : '',
        lastActiveAt: record.lastActiveAt,
        loaded: manager.getRuntime(tabId).loaded
      })
    }
    return { activeSpaceId: spaces.activeSpaceId, activeTabId: getActiveTabId(), tabs }
  })
  setFaviconCacheProvider((profileId, url) => faviconForUrl(profileId, url))
  setBrowserScopeResolver((contents) => {
    if (isMainContent(contents) || isRendererContents(contents)) {
      return true
    }
    return findTabManagerByContentsId(contents.id) !== null
  })
  setContentsWindowResolver((contents) => {
    const found = findTabManagerByContentsId(contents.id)
    if (!found) {
      return null
    }
    return found.manager.getWindowOfTab(found.tabId)
  })
  setContentsWindowIdResolver((contents) => windowForContents(contents)?.id ?? null)
  requestBroadcast()

  app.on('before-quit', (event) => {
    if (quitStarted) {
      return
    }
    event.preventDefault()
    void runGracefulShutdown()
      .catch((error) => {
        console.error('[pola] graceful shutdown failed', error)
      })
      .then(() => app.quit())
  })
  app.on('window-all-closed', () => {
    app.quit()
  })
}

if (hasLock) {
  captureOpenUrls()
  void bootstrap().catch((error) => {
    console.error('[pola] startup failed', error)
    app.quit()
  })
}
