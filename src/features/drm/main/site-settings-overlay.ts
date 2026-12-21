import { WebContentsView } from 'electron'

import {
  barePreloadPath,
  focusMainContent,
  getMainWindow,
  loadRendererContents,
  registerRendererContents
} from '@/features/shell/main'

interface SiteSettingsOverlayHost {
  onOverlayLost(): void
}

let hostRef: SiteSettingsOverlayHost | null = null
let overlayView: WebContentsView | null = null
let unregisterContents: (() => void) | null = null
let attached = false
let hookedWindow: Electron.BrowserWindow | null = null
let resizeListener: (() => void) | null = null
let closedListener: (() => void) | null = null

function activeWindow(): Electron.BrowserWindow | null {
  const window = getMainWindow()
  if (!window || window.isDestroyed()) {
    return null
  }
  return window
}

function applyBounds(view: WebContentsView): void {
  const window = activeWindow()
  if (!window) {
    return
  }
  const [width, height] = window.getContentSize()
  view.setBounds({ x: 0, y: 0, width, height })
}

function detachOverlay(): void {
  const view = overlayView
  const window = activeWindow()
  if (view && !view.webContents.isDestroyed()) {
    view.setVisible(false)
    if (attached && window) {
      try {
        window.contentView.removeChildView(view)
      } catch (error) {
        console.warn('[pola] site settings view detach failed', error)
      }
    }
  }
  attached = false
}

function destroyOverlay(): void {
  const view = overlayView
  overlayView = null
  detachOverlay()
  if (unregisterContents) {
    unregisterContents()
    unregisterContents = null
  }
  if (view) {
    try {
      if (!view.webContents.isDestroyed()) {
        view.webContents.close()
      }
    } catch (error) {
      console.warn('[pola] site settings view close failed', error)
    }
  }
}

function hookWindow(window: Electron.BrowserWindow): void {
  if (hookedWindow === window) {
    return
  }
  if (hookedWindow && resizeListener && closedListener) {
    hookedWindow.off('resize', resizeListener)
    hookedWindow.off('closed', closedListener)
  }
  hookedWindow = window
  resizeListener = () => {
    if (overlayView && attached) {
      applyBounds(overlayView)
    }
  }
  closedListener = () => {
    destroyOverlay()
    hookedWindow = null
    resizeListener = null
    closedListener = null
  }
  window.on('resize', resizeListener)
  window.on('closed', closedListener)
}

function ensureOverlay(): WebContentsView | null {
  if (overlayView && !overlayView.webContents.isDestroyed()) {
    return overlayView
  }
  if (overlayView) {
    destroyOverlay()
  }
  const window = activeWindow()
  if (!window) {
    return null
  }
  hookWindow(window)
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
    destroyOverlay()
    hostRef?.onOverlayLost()
  })
  unregisterContents = registerRendererContents(created.webContents)
  overlayView = created
  loadRendererContents(created.webContents, 'sitesettings')
  return created
}

export function setupSiteSettingsOverlay(host: SiteSettingsOverlayHost): void {
  hostRef = host
}

export function openSiteSettingsOverlay(): boolean {
  const window = activeWindow()
  if (!window) {
    return false
  }
  const view = ensureOverlay()
  if (!view) {
    return false
  }
  if (!attached) {
    window.contentView.addChildView(view)
    attached = true
  }
  applyBounds(view)
  view.setVisible(true)
  view.webContents.focus()
  return true
}

export function closeSiteSettingsOverlay(restoreFocus = true): void {
  detachOverlay()
  if (restoreFocus) {
    focusMainContent()
  }
}
