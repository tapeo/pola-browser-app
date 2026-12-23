import { ipcMain, webContents, WebContentsView } from 'electron'
import { z } from 'zod'
import type { FeatureContext } from '@/shared/main/feature'
import {
  attachView,
  barePreloadPath,
  detachView,
  getCurrentWindowId,
  getMainWindow,
  getWindowById,
  loadRendererContents,
  registerRendererContents
} from '@/features/shell/main'
import { adoptTabRecord, getSpacesSlice, rememberClosedPreview } from '@/features/spaces/main'
import { getTabManager, getTabManagerForWindow } from '@/features/tabs/main'
import type { LinkPreviewView, TabRecord } from '@/shared/common/types'
import { previewCardRelativeRect } from '../shared/bounds'
import {
  LINK_ESCAPE_CHANNEL,
  LINK_PREVIEW_OPEN_CHANNEL,
  LINK_PREVIEW_STATE_CHANNEL,
  LINK_PREVIEW_STATE_QUERY
} from '../shared/channels'
import { isExternalAppLink } from '../shared/host'

interface OverlayState {
  view: WebContentsView | null
  unregister: (() => void) | null
  visible: boolean
  lastOrderKey: string
}

let ctxRef: FeatureContext | null = null
const overlays = new Map<number, OverlayState>()
let warmupTimer: ReturnType<typeof setTimeout> | null = null
let unsubscribeSpaces: (() => void) | null = null

function overlayState(): OverlayState {
  const id = getCurrentWindowId()
  let state = overlays.get(id)
  if (!state) {
    state = { view: null, unregister: null, visible: false, lastOrderKey: '' }
    overlays.set(id, state)
  }
  return state
}

function destroyOverlayState(id: number): void {
  const state = overlays.get(id)
  if (!state) {
    return
  }
  overlays.delete(id)
  if (state.unregister) {
    state.unregister()
    state.unregister = null
  }
  const view = state.view
  state.view = null
  state.visible = false
  state.lastOrderKey = ''
  if (!view) {
    return
  }
  detachView(view)
  try {
    if (!view.webContents.isDestroyed()) {
      view.webContents.close()
    }
  } catch {
    // Already destroyed.
  }
}

function ensureOverlayView(state: OverlayState): WebContentsView | null {
  if (state.view && !state.view.webContents.isDestroyed()) {
    return state.view
  }
  if (state.view) {
    destroyOverlayState(getCurrentWindowId())
  }
  const window = getMainWindow()
  if (!window || window.isDestroyed()) {
    return null
  }
  const created = new WebContentsView({
    webPreferences: {
      preload: barePreloadPath(),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
      v8CacheOptions: 'bypassHeatCheck'
    }
  })
  created.setBackgroundColor('#00000000')
  attachView(created, window)
  created.setVisible(false)
  created.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  state.unregister = registerRendererContents(created.webContents)
  state.view = created
  getTabManager().setPreviewOverlayView(created)
  loadRendererContents(created.webContents, 'linkpreview')
  return created
}

function hideOverlay(state: OverlayState): void {
  if (state.view && !state.view.webContents.isDestroyed() && state.visible) {
    state.view.setVisible(false)
  }
  state.visible = false
  state.lastOrderKey = ''
}

function applyOverlayLayout(): void {
  const manager = getTabManager()
  const state = overlayState()
  const previewId = manager.getActivePreviewId()
  const layout = ctxRef?.layout.compute()
  if (!previewId || !layout || layout.htmlFullScreen || layout.tab.width <= 1 || layout.tab.height <= 1) {
    hideOverlay(state)
    return
  }
  const window = getWindowById(getCurrentWindowId())
  if (!window || window.isDestroyed()) {
    hideOverlay(state)
    return
  }
  const view = ensureOverlayView(state)
  if (!view) {
    hideOverlay(state)
    return
  }
  attachView(view, window)
  view.setBounds(layout.tab)
  let becameVisible = false
  if (!state.visible) {
    view.setVisible(true)
    state.visible = true
    becameVisible = true
  }
  const orderKey = `${previewId}:${layout.tab.x}:${layout.tab.y}:${layout.tab.width}:${layout.tab.height}`
  if (becameVisible || orderKey !== state.lastOrderKey) {
    state.lastOrderKey = orderKey
    manager.refreshPreviewOrder()
  }
}

function buildLinkPreviewView(): LinkPreviewView {
  // Windows without a tab manager (Settings and other auxiliary windows) have no link preview.
  const manager = getTabManagerForWindow(getCurrentWindowId())
  const layout = ctxRef?.layout.compute()
  const previewTabId = manager?.getActivePreviewId() ?? null
  const parentTabId = manager?.getActivePreviewParentId() ?? null
  const card = previewTabId && layout ? previewCardRelativeRect(layout.tab) : null
  return {
    previewTabId,
    parentTabId,
    card,
    opening: false
  }
}

function tabAllowsPreview(tabId: string | null): boolean {
  if (!tabId) {
    return false
  }
  const manager = getTabManager()
  if (manager.isPreviewTab(tabId) || manager.getDockedTabId() === tabId) {
    return false
  }
  const placement = getSpacesSlice().placements[tabId]
  return placement?.kind === 'pinned' || placement?.kind === 'essential'
}

function sendTabPreviewState(contents: Electron.WebContents): void {
  try {
    if (contents.isDestroyed()) {
      return
    }
    const tabId = getTabManager().findTabIdByWebContentsId(contents.id)
    if (!tabId) {
      return
    }
    contents.send(LINK_PREVIEW_STATE_CHANNEL, tabAllowsPreview(tabId))
  } catch {
    // The view may be closing.
  }
}

function refreshTabPreviewStates(): void {
  for (const contents of webContents.getAllWebContents()) {
    sendTabPreviewState(contents)
  }
}

export function registerLinkPreview(ctx: FeatureContext): void {
  ctxRef = ctx

  ctx.view.register(() => ({ linkPreview: buildLinkPreviewView() }))

  ipcMain.on(LINK_PREVIEW_STATE_QUERY, (event) => {
    const tabId = getTabManager().findTabIdByWebContentsId(event.sender.id)
    event.returnValue = tabAllowsPreview(tabId)
  })

  ipcMain.on(LINK_PREVIEW_OPEN_CHANNEL, (event, payload: unknown) => {
    if (!payload || typeof payload !== 'object') {
      return
    }
    const url = (payload as Record<string, unknown>).url
    if (typeof url !== 'string') {
      return
    }
    const manager = getTabManager()
    const tabId = manager.findTabIdByWebContentsId(event.sender.id)
    if (!tabId) {
      return
    }
    const record = manager.getRecord(tabId)
    if (!record || !tabAllowsPreview(tabId) || !isExternalAppLink(record.url, url)) {
      manager.openUrl(tabId, url)
      return
    }
    if (!manager.openPreview(tabId, url)) {
      manager.openUrl(tabId, url)
    }
  })

  ipcMain.on(LINK_ESCAPE_CHANNEL, (event) => {
    const manager = getTabManager()
    const previewId = manager.getActivePreviewId()
    if (!previewId) {
      return
    }
    const contents = manager.getWebContents(previewId)
    if (!contents || contents.isDestroyed() || contents.id !== event.sender.id) {
      return
    }
    manager.closePreview(previewId, { remember: true, focus: true })
  })

  ctx.commands.register({
    id: 'linkPreview.close',
    title: 'Close preview',
    category: 'Navigation',
    scope: 'browser',
    schema: z.undefined(),
    run: () => {
      const manager = getTabManager()
      const previewId = manager.getActivePreviewId()
      if (!previewId) {
        return false
      }
      return manager.closePreview(previewId, { remember: true, focus: true })
    }
  })
  ctx.commands.register({
    id: 'linkPreview.openAsTab',
    title: 'Open preview as tab',
    category: 'Navigation',
    defaultKeys: 'Cmd+O',
    scope: 'browser',
    schema: z.undefined(),
    run: () => {
      const manager = getTabManager()
      const previewId = manager.getActivePreviewId()
      if (!previewId) {
        return false
      }
      if (!manager.promotePreview(previewId)) {
        return false
      }
      return adoptTabRecord(previewId, { activate: true })
    }
  })
  ctx.commands.register({
    id: 'linkPreview.openInPanel',
    title: 'Open preview in side panel',
    category: 'Side panel',
    scope: 'browser',
    schema: z.undefined(),
    run: () => {
      const manager = getTabManager()
      const previewId = manager.getActivePreviewId()
      if (!previewId) {
        return false
      }
      if (!manager.promotePreview(previewId)) {
        return false
      }
      if (!adoptTabRecord(previewId, { activate: false })) {
        return false
      }
      void ctx.commands.execute(
        'tabs.showInPanel',
        { tabId: previewId, openPanel: true },
        { source: 'menu' }
      )
      return true
    }
  })

  ctx.events.on('window.closed', (payload) => {
    const id = (payload as { windowId: number }).windowId
    if (overlays.has(id)) {
      destroyOverlayState(id)
    }
  })
  ctx.events.on('link-preview.changed', () => {
    applyOverlayLayout()
    ctx.ui.notify()
  })

  ctx.events.on('link-preview.closed', (payload) => {
    const data = payload as { remember?: boolean; record?: TabRecord }
    if (data.remember === true && data.record) {
      rememberClosedPreview(data.record)
    }
    applyOverlayLayout()
    ctx.ui.notify()
  })

  ctx.layout.onChange(() => {
    applyOverlayLayout()
  })
}

export function startLinkPreview(ctx: FeatureContext): void {
  ctxRef = ctx
  unsubscribeSpaces = ctx.store.onChange((name) => {
    if (name === 'spaces') {
      refreshTabPreviewStates()
    }
  })
  ctx.events.on('tab.view-created', (payload) => {
    const data = payload as { webContents: Electron.WebContents }
    sendTabPreviewState(data.webContents)
    data.webContents.once('dom-ready', () => {
      sendTabPreviewState(data.webContents)
    })
  })
  ctx.events.on('tab.docked', () => {
    refreshTabPreviewStates()
  })
  ctx.events.on('tab.undocked', () => {
    refreshTabPreviewStates()
  })
  refreshTabPreviewStates()
  applyOverlayLayout()
  if (warmupTimer) {
    clearTimeout(warmupTimer)
  }
  warmupTimer = setTimeout(() => {
    warmupTimer = null
    ensureOverlayView(overlayState())
  }, 1500)
}

export function stopLinkPreview(): void {
  if (warmupTimer) {
    clearTimeout(warmupTimer)
    warmupTimer = null
  }
  if (unsubscribeSpaces) {
    unsubscribeSpaces()
    unsubscribeSpaces = null
  }
  for (const id of [...overlays.keys()]) {
    destroyOverlayState(id)
  }
}
