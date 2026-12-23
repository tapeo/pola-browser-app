import { WebContentsView, app, webContents } from 'electron'
import type { FeatureContext } from '@/shared/main/feature'
import {
  attachView,
  barePreloadPath,
  detachView,
  focusMainContent,
  getCurrentWindowId,
  getMainWindow,
  getViewWindow,
  loadRendererContents,
  registerRendererContents
} from '@/features/shell/main'
import { panelResizerBounds, panelResizerShieldBounds } from './resizerBounds'

let ctxRef: FeatureContext | null = null
let resizerView: WebContentsView | null = null
let unregisterResizerContents: (() => void) | null = null
let dragging = false
let lastFocusedContents: Electron.WebContents | null = null
let windowBlurListener: (() => void) | null = null

function trackFocus(contents: Electron.WebContents): void {
  contents.on('focus', () => {
    if (resizerView && contents === resizerView.webContents) {
      return
    }
    lastFocusedContents = contents
  })
}

function detachWindowBlur(): void {
  if (!windowBlurListener) {
    return
  }
  const window = getMainWindow()
  if (window && !window.isDestroyed()) {
    window.off('blur', windowBlurListener)
  }
  windowBlurListener = null
}

function destroyResizerView(): void {
  const view = resizerView
  if (!view) {
    return
  }
  resizerView = null
  if (unregisterResizerContents) {
    unregisterResizerContents()
    unregisterResizerContents = null
  }
  detachView(view)
  try {
    if (!view.webContents.isDestroyed()) {
      view.webContents.close()
    }
  } catch (error) {
    console.warn('[pola] panel resizer close failed', error)
  }
}

function ensureResizerView(): WebContentsView | null {
  if (resizerView && !resizerView.webContents.isDestroyed()) {
    return resizerView
  }
  if (resizerView) {
    destroyResizerView()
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
  created.webContents.on('render-process-gone', () => {
    if (resizerView !== created) {
      return
    }
    destroyResizerView()
  })
  unregisterResizerContents = registerRendererContents(created.webContents)
  resizerView = created
  loadRendererContents(created.webContents, 'panelresizer')
  return created
}

function restoreFocus(): void {
  const target = lastFocusedContents
  if (target && !target.isDestroyed() && target !== resizerView?.webContents) {
    target.focus()
    return
  }
  focusMainContent()
}

export function setupResizer(ctx: FeatureContext): void {
  ctxRef = ctx
  app.on('web-contents-created', (_event, contents) => {
    trackFocus(contents)
  })
  for (const contents of webContents.getAllWebContents()) {
    trackFocus(contents)
  }
}

export function applyResizerLayout(): void {
  if (!ctxRef) {
    return
  }
  const layout = ctxRef.layout.compute()
  const bounds = panelResizerBounds(layout)
  if (!bounds) {
    if (dragging) {
      dragging = false
      detachWindowBlur()
      restoreFocus()
    }
    if (
      resizerView &&
      !resizerView.webContents.isDestroyed() &&
      getViewWindow(resizerView)?.id === getCurrentWindowId()
    ) {
      resizerView.setVisible(false)
    }
    return
  }
  const view = ensureResizerView()
  const window = getMainWindow()
  if (!view || !window || window.isDestroyed()) {
    return
  }
  const owner = getViewWindow(view)
  if (owner && owner.id !== window.id) {
    // The panel belongs to another window; this window has no resizer bounds.
    return
  }
  let target = bounds
  if (dragging) {
    target = panelResizerShieldBounds(layout)
  }
  const children = [...(window.contentView.children as Electron.View[])]
  const top = children[children.length - 1]
  if (top !== view) {
    attachView(view, window)
  }
  view.setBounds(target)
  view.setVisible(true)
}

export function startResize(): boolean {
  if (!ctxRef) {
    return false
  }
  dragging = true
  const window = getMainWindow()
  if (window && !window.isDestroyed()) {
    detachWindowBlur()
    windowBlurListener = () => {
      endResize()
    }
    window.on('blur', windowBlurListener)
  }
  applyResizerLayout()
  return true
}

export function endResize(): boolean {
  if (!ctxRef) {
    return false
  }
  const wasDragging = dragging
  dragging = false
  detachWindowBlur()
  applyResizerLayout()
  if (wasDragging) {
    restoreFocus()
  }
  return true
}
