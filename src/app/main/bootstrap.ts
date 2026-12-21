import fs from 'node:fs'
import path from 'node:path'
import { tmpdir } from 'node:os'
import { app, components, ipcMain } from 'electron'
import type { CommandResult, LayoutFrameEvent, UiEvent, ViewState } from '@/shared/common/types'
import { isBackgroundWindows } from '@/shared/main/background-windows'
import { CommandRegistry } from '@/shared/main/commands'
import { EventBus } from '@/shared/main/events'
import type { Feature, FeatureContext, UiChannel } from '@/shared/main/feature'
import { LayoutRegistry } from '@/shared/main/layout'
import { Store } from '@/shared/main/store'
import { ViewRegistry } from '@/shared/main/view'
import { buildFeatures } from '@/app/main/features'
import { applyLocaleFromSettings, getMainWindow, getRendererContents, isMainContent, isRendererContents } from '@/features/shell/main'
import { captureOpenUrls } from '@/features/default-browser/main'
import { cleanUserAgent } from '@/features/profiles/main'
import { getTabManager, getTabsSlice, setFaviconCacheProvider } from '@/features/tabs/main'
import { getDialogCalls, setDialogStub } from '@/shared/main/dialogs'
import { clearSyncTestState, flushSyncBeforeQuit, setSyncAuthState, setSyncTransport } from '@/features/sync/main'
import { clearLicenseTestState, setLicenseTransport } from '@/features/license/main'
import {
  clearUpdaterTestState,
  setUpdaterCapabilityOverride,
  setUpdaterInstallerStub,
  setUpdaterQuitPreparer,
  setUpdaterTransport
} from '@/features/updater/main'
import { setBrowserScopeResolver } from '@/features/keybindings/main'
import { hasPictureInPicture } from '@/features/media/main'
import { getActiveTabId, getSpacesSlice, setTabPictureInPictureResolver } from '@/features/spaces/main'
import { faviconForUrl, setTabCandidatesProvider } from '@/features/suggestions/main'
import type { TabCandidate } from '@/features/suggestions/shared/types'
import { getWebAuthnMode, getWebAuthnReason } from '@/shared/main/web-authn-mode'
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

function setupApplicationMenuFallback(): void {
  return
}

async function bootstrap(): Promise<void> {
  await app.whenReady()
  if (!webAuthnSelfCheck && process.env.POLA_E2E !== '1' && typeof components?.whenReady === 'function') {
    try {
      await components.whenReady()
    } catch (error) {
      console.warn('[pola] Widevine component not ready', error)
    }
  }
  if (process.platform === 'darwin' && !app.isPackaged && app.dock) {
    app.dock.setIcon(path.join(app.getAppPath(), 'resources', 'icon.png'))
  }
  const store = new Store({ dir: app.getPath('userData') })
  const commands = new CommandRegistry()
  const events = new EventBus()
  const layout = new LayoutRegistry()
  const view = new ViewRegistry()
  let broadcastTimer: ReturnType<typeof setTimeout> | null = null
  let lastBroadcast = ''

  const viewSubscribers = new Set<Electron.WebContents>()
  const broadcast = () => {
    if (viewSubscribers.size === 0) {
      return
    }
    const state = view.build()
    const serialized = JSON.stringify(state)
    if (serialized === lastBroadcast) {
      return
    }
    lastBroadcast = serialized
    for (const contents of [...viewSubscribers]) {
      if (contents.isDestroyed()) {
        viewSubscribers.delete(contents)
        continue
      }
      contents.send('pola:view', state)
    }
  }
  const requestBroadcast = () => {
    if (broadcastTimer) {
      return
    }
    broadcastTimer = setTimeout(() => {
      broadcastTimer = null
      broadcast()
    }, 30)
  }
  const ui: UiChannel = {
    notify: requestBroadcast,
    push: (event: UiEvent) => {
      const window = getMainWindow()
      if (window && !window.isDestroyed()) {
        window.webContents.send('pola:ui', event)
      }
      for (const contents of getRendererContents()) {
        if (!contents.isDestroyed()) {
          contents.send('pola:ui', event)
        }
      }
    }
  }
  let layoutWasAnimating = false
  let lastFrame: LayoutFrameEvent | null = null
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
    left.divider === right.divider
  layout.onChange(() => {
    const snapshot = layout.compute()
    const tabLeft = snapshot.tab.x
    const tabRight = snapshot.windowWidth - snapshot.tab.x - snapshot.tab.width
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
      tabLeft,
      tabRight,
      divider: snapshot.divider
    }
    if (!lastFrame || !sameFrame(frame, lastFrame)) {
      lastFrame = frame
      const window = getMainWindow()
      if (window && !window.isDestroyed()) {
        window.webContents.send('pola:ui', frame)
      }
    }
    const animating = snapshot.sidebarAnimating || snapshot.rightAnimating
    if (layoutWasAnimating && !animating) {
      requestBroadcast()
    }
    layoutWasAnimating = animating
  })
  const ctx: FeatureContext = {
    store,
    commands,
    events,
    layout,
    view,
    ui,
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
  ipcMain.handle('pola:command', async (event, payload: unknown): Promise<CommandResult> => {
    if (!payload || typeof payload !== 'object') {
      return { ok: false, error: t('Invalid request') }
    }
    const data = payload as { command?: unknown; args?: unknown }
    return commands.execute(String(data.command), data.args, { source: 'ui' })
  })
  ipcMain.on('pola:view-ready', (event) => {
    const sender = event.sender
    viewSubscribers.add(sender)
    sender.once('destroyed', () => {
      viewSubscribers.delete(sender)
    })
    sender.send('pola:view', view.build())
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
        await feature.stop()
      }
    }
    store.flush()
    await flushSyncBeforeQuit().catch(() => undefined)
  }
  setUpdaterQuitPreparer(runGracefulShutdown)
  if (process.env.POLA_E2E === '1') {
    ;(globalThis as Record<string, unknown>).__polaE2E = {
      getView: () => view.build(),
      getTabManager,
      getMainWindow,
      getUserData: () => app.getPath('userData'),
      setDialogStub,
      getDialogCalls,
      setSyncTransport,
      setSyncAuthState,
      clearSyncTestState,
      setLicenseTransport,
      clearLicenseTestState,
      setUpdaterTransport,
      setUpdaterInstallerStub,
      setUpdaterCapabilityOverride,
      clearUpdaterTestState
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
    return getTabManager().findTabIdByWebContentsId(contents.id) !== null
  })
  requestBroadcast()

  app.on('before-quit', (event) => {
    if (quitStarted) {
      return
    }
    event.preventDefault()
    void runGracefulShutdown().then(() => app.quit())
  })
  app.on('window-all-closed', () => {
    app.quit()
  })
  setupApplicationMenuFallback()
}

if (hasLock) {
  captureOpenUrls()
  void bootstrap().catch((error) => {
    console.error('[pola] startup failed', error)
    app.quit()
  })
}
