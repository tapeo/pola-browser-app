import { ipcMain, WebContentsView } from 'electron'
import { z } from 'zod'
import type { FeatureContext } from '@/shared/main/feature'
import {
  barePreloadPath,
  getMainWindow,
  getSettings,
  loadRendererContents,
  registerRendererContents
} from '@/features/shell/main'
import { getSpacesSlice, adoptTabRecord, rememberClosedPreview } from '@/features/spaces/main'
import { getTabManager } from '@/features/tabs/main'
import type { LinkPreviewView, TabRecord } from '@/shared/common/types'
import { previewCardRelativeRect } from '../shared/bounds'
import { isOtherHost, isOtherSite } from '../shared/domain'
import { LINK_CLICK_CHANNEL, LINK_ESCAPE_CHANNEL } from '../shared/channels'

let ctxRef: FeatureContext | null = null
let overlayView: WebContentsView | null = null
let unregisterOverlay: (() => void) | null = null
let overlayVisible = false
let lastOrderKey = ''
let warmupTimer: ReturnType<typeof setTimeout> | null = null

function destroyOverlayView(): void {
  if (unregisterOverlay) {
    unregisterOverlay()
    unregisterOverlay = null
  }
  const view = overlayView
  overlayView = null
  overlayVisible = false
  lastOrderKey = ''
  getTabManager().setPreviewOverlayView(null)
  if (!view) {
    return
  }
  const window = getMainWindow()
  if (window && !window.isDestroyed()) {
    try {
      window.contentView.removeChildView(view)
    } catch {
      // The view may already be detached.
    }
  }
  try {
    if (!view.webContents.isDestroyed()) {
      view.webContents.close()
    }
  } catch {
    // Already destroyed.
  }
}

function ensureOverlayView(): WebContentsView | null {
  if (overlayView && !overlayView.webContents.isDestroyed()) {
    return overlayView
  }
  if (overlayView) {
    destroyOverlayView()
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
  window.contentView.addChildView(created)
  created.setVisible(false)
  created.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  unregisterOverlay = registerRendererContents(created.webContents)
  overlayView = created
  getTabManager().setPreviewOverlayView(created)
  loadRendererContents(created.webContents, 'linkpreview')
  return created
}

function hideOverlay(): void {
  if (overlayView && !overlayView.webContents.isDestroyed() && overlayVisible) {
    overlayView.setVisible(false)
  }
  overlayVisible = false
}

function applyOverlayLayout(): void {
  const manager = getTabManager()
  const previewId = manager.getActivePreviewId()
  const layout = ctxRef?.layout.compute()
  if (!previewId || !layout || layout.htmlFullScreen || layout.tab.width <= 1 || layout.tab.height <= 1) {
    hideOverlay()
    return
  }
  const window = getMainWindow()
  if (!window || window.isDestroyed()) {
    hideOverlay()
    return
  }
  const view = ensureOverlayView()
  if (!view) {
    hideOverlay()
    return
  }
  view.setBounds(layout.tab)
  if (!overlayVisible) {
    view.setVisible(true)
    overlayVisible = true
  }
  const orderKey = `${previewId}:${layout.tab.x}:${layout.tab.y}:${layout.tab.width}:${layout.tab.height}`
  if (orderKey !== lastOrderKey) {
    lastOrderKey = orderKey
    manager.refreshPreviewOrder()
  }
}

function buildLinkPreviewView(): LinkPreviewView {
  const manager = getTabManager()
  const layout = ctxRef?.layout.compute()
  const previewTabId = manager.getActivePreviewId()
  const parentTabId = manager.getActivePreviewParentId()
  const card = previewTabId && layout ? previewCardRelativeRect(layout.tab) : null
  return {
    previewTabId,
    parentTabId,
    card,
    opening: false
  }
}

export function registerLinkPreview(ctx: FeatureContext): void {
  ctxRef = ctx

  ctx.view.register(() => ({ linkPreview: buildLinkPreviewView() }))

  ipcMain.on(LINK_CLICK_CHANNEL, (event, payload: unknown) => {
    let handled = false
    if (payload && typeof payload === 'object') {
      const data = payload as Record<string, unknown>
      if (typeof data.url === 'string') {
        handled = getTabManager().handlePreviewLinkClick(event.sender.id, {
          url: data.url,
          shift: data.shift === true,
          newTab: data.newTab === true
        })
      }
    }
    event.returnValue = handled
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

  ctx.events.on('settings.updated', () => {
    applyOverlayLayout()
  })

  ctx.layout.onChange(() => {
    applyOverlayLayout()
  })
}

export function startLinkPreview(ctx: FeatureContext): void {
  ctxRef = ctx
  const manager = getTabManager()
  manager.setPreviewPolicy({
    autoEnabled: () => getSettings().linkPreviewAuto !== false,
    isAutoSource: (tabId) => {
      const placement = getSpacesSlice().placements[tabId]
      return placement?.kind === 'pinned' || placement?.kind === 'essential'
    },
    allowNavigate: (sourceUrl, targetUrl) => isOtherSite(sourceUrl, targetUrl),
    allowNewTab: (sourceUrl, targetUrl) => isOtherHost(sourceUrl, targetUrl)
  })
  applyOverlayLayout()
  if (warmupTimer) {
    clearTimeout(warmupTimer)
  }
  warmupTimer = setTimeout(() => {
    warmupTimer = null
    ensureOverlayView()
  }, 1500)
}

export function stopLinkPreview(): void {
  if (warmupTimer) {
    clearTimeout(warmupTimer)
    warmupTimer = null
  }
  destroyOverlayView()
}
