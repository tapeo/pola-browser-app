import type { BrowserWindow } from 'electron'
import type { FeatureContext } from '@/shared/main/feature'
import { backgroundWindowOptions } from '@/shared/main/background-windows'
import { getWindowById, withWindow } from '@/features/shell/main'
import {
  LOADING_BAR_TOP_OFFSET,
  LOADING_BAR_WINDOW_HEIGHT,
  LOADING_BAR_WINDOW_NAME,
  LOADING_BAR_WINDOW_WIDTH
} from '../shared/loadingBar'
import type { LoadingBarPhase } from '../shared/loadingBar'

export interface LoadingBarVisualState {
  phase: LoadingBarPhase
  elapsed: number
  privateTab: boolean
}

type VisualProvider = () => LoadingBarVisualState | null

export class LoadingBarController {
  private ctx: FeatureContext
  private windowId: number
  private getVisual: VisualProvider
  private child: BrowserWindow | null = null
  private removeListeners: (() => void)[] = []
  private attachTimer: ReturnType<typeof setTimeout> | null = null

  constructor(ctx: FeatureContext, windowId: number, getVisual: VisualProvider) {
    this.ctx = ctx
    this.windowId = windowId
    this.getVisual = getVisual
    this.installWindowHooks()
  }

  private run<T>(fn: () => T): T {
    return withWindow(this.windowId, fn)
  }

  private installWindowHooks(): void {
    const window = getWindowById(this.windowId)
    if (!window || window.isDestroyed()) {
      return
    }
    const handler = (details: Electron.HandlerDetails): Electron.WindowOpenHandlerResponse => {
      if (details.url !== 'about:blank' || details.frameName !== LOADING_BAR_WINDOW_NAME) {
        return { action: 'deny' }
      }
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          ...backgroundWindowOptions(),
          show: false,
          frame: false,
          transparent: true,
          backgroundColor: '#00000000',
          hasShadow: false,
          resizable: false,
          movable: false,
          minimizable: false,
          maximizable: false,
          fullscreenable: false,
          focusable: false,
          skipTaskbar: true,
          roundedCorners: false,
          title: 'Pola loading bar',
          parent: window
        }
      }
    }
    window.webContents.setWindowOpenHandler(handler)
    const onCreated = (child: BrowserWindow, details: Electron.DidCreateWindowDetails): void => {
      if (details.frameName !== LOADING_BAR_WINDOW_NAME) {
        return
      }
      this.attachChild(child)
    }
    window.webContents.on('did-create-window', onCreated)
    const onMainNavigation = (event: Electron.Event<Electron.WebContentsDidStartNavigationEventParams>): void => {
      if (!event.isMainFrame || event.isSameDocument) {
        return
      }
      this.closeChild()
    }
    window.webContents.on('did-start-navigation', onMainNavigation)
    const reposition = (): void => {
      if (!this.child || this.child.isDestroyed() || !this.child.isVisible()) {
        return
      }
      this.placeChild(this.child)
    }
    const onMove = this.runBind(reposition)
    window.on('move', onMove)
    window.on('resize', onMove)
    const onClosed = (): void => {
      this.closeChild()
    }
    window.on('closed', onClosed)
    this.removeListeners.push(() => {
      window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
      window.webContents.removeListener('did-create-window', onCreated)
      window.webContents.removeListener('did-start-navigation', onMainNavigation)
      window.removeListener('move', onMove)
      window.removeListener('resize', onMove)
      window.removeListener('closed', onClosed)
    })
  }

  private runBind(fn: () => void): () => void {
    return () => {
      withWindow(this.windowId, fn)
    }
  }

  private attachChild(child: BrowserWindow): void {
    if (this.child && this.child !== child && !this.child.isDestroyed()) {
      this.child.close()
    }
    this.child = child
    if (typeof child.setFocusable === 'function') {
      child.setFocusable(false)
    }
    child.setIgnoreMouseEvents(true, { forward: true })
    child.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    child.on('focus', () => {
      child.blur()
    })
    child.on('closed', () => {
      if (this.child === child) {
        this.child = null
      }
    })
    if (this.attachTimer !== null) {
      clearTimeout(this.attachTimer)
    }
    this.attachTimer = setTimeout(() => {
      this.attachTimer = null
      this.sync()
    }, 30)
  }

  private placeChild(child: BrowserWindow): void {
    const window = getWindowById(this.windowId)
    if (!window || window.isDestroyed()) {
      return
    }
    const layout = this.ctx.layout.compute()
    if (layout.htmlFullScreen) {
      return
    }
    const content = window.getContentBounds()
    const width = Math.min(LOADING_BAR_WINDOW_WIDTH, Math.max(0, layout.tab.width))
    const centered = layout.tab.x + Math.round((layout.tab.width - width) / 2)
    const x = Math.round(content.x + Math.max(layout.tab.x, centered))
    const y = Math.round(content.y + layout.tab.y + LOADING_BAR_TOP_OFFSET)
    child.setBounds({ x, y, width, height: LOADING_BAR_WINDOW_HEIGHT })
  }

  sync(): void {
    this.run(() => {
      const window = getWindowById(this.windowId)
      const child = this.child
      if (!window || window.isDestroyed() || !child || child.isDestroyed()) {
        return
      }
      const layout = this.ctx.layout.compute()
      const visual = this.getVisual()
      if (!visual || layout.htmlFullScreen) {
        if (child.isVisible()) {
          child.hide()
        }
        return
      }
      this.placeChild(child)
      if (!child.isVisible()) {
        child.showInactive()
      }
    })
  }

  closeChild(): void {
    if (this.attachTimer !== null) {
      clearTimeout(this.attachTimer)
      this.attachTimer = null
    }
    const child = this.child
    this.child = null
    if (child && !child.isDestroyed()) {
      try {
        child.hide()
      } catch {
        // window may be closing
      }
      try {
        child.close()
      } catch {
        // window may be closing
      }
    }
  }

  destroy(): void {
    this.closeChild()
    for (const remove of this.removeListeners) {
      remove()
    }
    this.removeListeners = []
  }
}
