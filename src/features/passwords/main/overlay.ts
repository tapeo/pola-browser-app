import { BrowserWindow, WebContentsView } from 'electron'
import type { Rect } from '@/shared/common/types'
import {
  barePreloadPath,
  loadRendererContents,
  registerRendererContents
} from '@/features/shell/main'

interface OverlayHost {
  onOverlayLost(): void
  onWindowGeometryChanged(): void
}

let hostRef: OverlayHost | null = null
let overlayView: WebContentsView | null = null
let unregisterContents: (() => void) | null = null
let attachedWindow: BrowserWindow | null = null
let attachedWindowId: number | null = null
let resizeListener: (() => void) | null = null
let closedListener: (() => void) | null = null
let visible = false

function detachFromWindow(): void {
  if (attachedWindow && !attachedWindow.isDestroyed() && overlayView) {
    try {
      attachedWindow.contentView.removeChildView(overlayView)
    } catch {}
  }
  if (attachedWindow && resizeListener) {
    attachedWindow.off('resize', resizeListener)
  }
  if (attachedWindow && closedListener) {
    attachedWindow.off('closed', closedListener)
  }
  attachedWindow = null
  attachedWindowId = null
  resizeListener = null
  closedListener = null
}

function destroyView(): void {
  const view = overlayView
  detachFromWindow()
  overlayView = null
  visible = false
  if (unregisterContents) {
    unregisterContents()
    unregisterContents = null
  }
  if (!view) {
    return
  }
  try {
    if (!view.webContents.isDestroyed()) {
      view.webContents.close()
    }
  } catch {}
}

function ensureView(): WebContentsView | null {
  if (overlayView && !overlayView.webContents.isDestroyed()) {
    return overlayView
  }
  if (overlayView) {
    destroyView()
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
  created.setBounds({ x: 0, y: 0, width: 0, height: 0 })
  created.setVisible(false)
  created.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  created.webContents.on('render-process-gone', () => {
    if (overlayView !== created) {
      return
    }
    destroyView()
    hostRef?.onOverlayLost()
  })
  unregisterContents = registerRendererContents(created.webContents)
  overlayView = created
  loadRendererContents(created.webContents, 'passwords')
  return created
}

function attach(window: BrowserWindow): void {
  if (attachedWindowId === window.id && attachedWindow === window) {
    return
  }
  detachFromWindow()
  const view = overlayView
  if (!view) {
    return
  }
  window.contentView.addChildView(view)
  attachedWindow = window
  attachedWindowId = window.id
  resizeListener = () => {
    hostRef?.onWindowGeometryChanged()
  }
  closedListener = () => {
    destroyView()
  }
  window.on('resize', resizeListener)
  window.on('closed', closedListener)
}

export function setupOverlayHost(host: OverlayHost): void {
  hostRef = host
}

export function showOverlay(window: BrowserWindow, bounds: Rect): void {
  if (window.isDestroyed()) {
    hideOverlay()
    return
  }
  const view = ensureView()
  if (!view) {
    return
  }
  attach(window)
  view.setBounds(bounds)
  if (!visible) {
    window.contentView.addChildView(view)
    view.setVisible(true)
    visible = true
  }
}

export function hideOverlay(): void {
  if (overlayView && visible && !overlayView.webContents.isDestroyed()) {
    overlayView.setVisible(false)
  }
  visible = false
}

export function overlayContents(): Electron.WebContents | null {
  if (overlayView && !overlayView.webContents.isDestroyed()) {
    return overlayView.webContents
  }
  return null
}

export function destroyOverlay(): void {
  destroyView()
}

export function attachedOverlayWindowId(): number | null {
  return attachedWindowId
}
