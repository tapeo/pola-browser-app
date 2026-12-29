import { WebContentsView } from 'electron'
import { TOP_TABS_STRIP_HEIGHT } from '@/shared/common/constants'
import type { TabSpanelAnchor, TabSpanelView } from '@/shared/common/types'
import type { FeatureContext } from '@/shared/main/feature'
import {
  attachView,
  barePreloadPath,
  detachView,
  focusMainContent,
  getCurrentWindowId,
  getMainWindow,
  getViewWindow,
  getWindowById,
  loadRendererContents,
  registerRendererContents
} from '@/features/shell/main'
import { getTabManager } from '@/features/tabs/main'
import type { SpacesSlice } from './state'

interface TabSpanelDeps {
  getSlice: () => SpacesSlice
}

const BLUR_CLOSE_DELAY_MS = 140

let ctxRef: FeatureContext | null = null
let deps: TabSpanelDeps | null = null
let panelView: WebContentsView | null = null
let unregisterContents: (() => void) | null = null
let attached = false
let panelWindowId: number | null = null
let nativeMenusOpen = 0
let nativeMenusFromPanel = 0
let blurTimer: ReturnType<typeof setTimeout> | null = null
let hookedWindow: Electron.BrowserWindow | null = null
let resizeListener: (() => void) | null = null
let closedListener: (() => void) | null = null
let state: TabSpanelView = {
  open: false,
  mode: 'folder',
  folderId: null,
  spaceId: '',
  anchor: null
}

function notifyView(): void {
  ctxRef?.ui.notify()
}

function clearBlurTimer(): void {
  if (blurTimer) {
    clearTimeout(blurTimer)
    blurTimer = null
  }
}

function currentWindow(): Electron.BrowserWindow | null {
  const window = getWindowById(getCurrentWindowId())
  if (window && !window.isDestroyed()) {
    return window
  }
  return getMainWindow()
}

function applyBounds(view: WebContentsView, window: Electron.BrowserWindow): void {
  const [width, height] = window.getContentSize()
  const top = Math.min(TOP_TABS_STRIP_HEIGHT, height)
  view.setBounds({ x: 0, y: top, width, height: Math.max(0, height - top) })
}

function detachPanel(): void {
  const view = panelView
  if (!view) {
    attached = false
    return
  }
  if (!view.webContents.isDestroyed()) {
    view.setVisible(false)
  }
  if (attached) {
    detachView(view)
  }
  attached = false
}

function unhookWindow(): void {
  if (!hookedWindow) {
    return
  }
  if (resizeListener) {
    hookedWindow.off('resize', resizeListener)
  }
  if (closedListener) {
    hookedWindow.off('closed', closedListener)
  }
  hookedWindow = null
  resizeListener = null
  closedListener = null
}

function destroyPanelView(): void {
  clearBlurTimer()
  const view = panelView
  panelView = null
  detachPanel()
  unhookWindow()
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
      console.warn('[pola] tab panel view close failed', error)
    }
  }
  if (state.open) {
    state = { ...state, open: false, anchor: null }
    notifyView()
  }
}

function hookWindow(window: Electron.BrowserWindow): void {
  if (hookedWindow === window) {
    return
  }
  unhookWindow()
  hookedWindow = window
  resizeListener = () => {
    if (state.open) {
      closeTabSpanel(false)
    }
  }
  closedListener = () => {
    if (panelWindowId === window.id) {
      panelWindowId = null
    }
    destroyPanelView()
  }
  window.on('resize', resizeListener)
  window.on('closed', closedListener)
}

function scheduleBlurClose(): void {
  if (!state.open) {
    return
  }
  clearBlurTimer()
  blurTimer = setTimeout(() => {
    blurTimer = null
    if (!state.open) {
      return
    }
    if (nativeMenusOpen > 0) {
      scheduleBlurClose()
      return
    }
    if (panelView && !panelView.webContents.isDestroyed() && panelView.webContents.isFocused()) {
      return
    }
    closeTabSpanel(false)
  }, BLUR_CLOSE_DELAY_MS)
}

function ensurePanelView(window: Electron.BrowserWindow): WebContentsView | null {
  if (panelView && !panelView.webContents.isDestroyed()) {
    return panelView
  }
  if (panelView) {
    destroyPanelView()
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
    if (panelView !== created) {
      return
    }
    destroyPanelView()
  })
  created.webContents.on('blur', () => {
    scheduleBlurClose()
  })
  created.webContents.on('did-finish-load', () => {
    if (state.open && panelView === created && !created.webContents.isDestroyed()) {
      created.webContents.focus()
    }
  })
  unregisterContents = registerRendererContents(created.webContents, window.id)
  panelView = created
  loadRendererContents(created.webContents, 'tabspanel')
  return created
}

function showPanel(next: TabSpanelView, anchor: TabSpanelAnchor, window: Electron.BrowserWindow): void {
  clearBlurTimer()
  if (panelWindowId !== window.id) {
    detachPanel()
    panelWindowId = window.id
    hookWindow(window)
  }
  const view = ensurePanelView(window)
  if (!view) {
    return
  }
  if (!attached || getViewWindow(view)?.id !== window.id) {
    attachView(view, window)
    attached = true
  }
  applyBounds(view, window)
  view.setVisible(true)
  state = { ...next, open: true, anchor }
  notifyView()
  if (!view.webContents.isDestroyed()) {
    view.webContents.focus()
  }
}

function closeWithFocus(): void {
  const contents = getTabManager().getActiveWebContents()
  if (contents && !contents.isDestroyed()) {
    contents.focus()
    return
  }
  focusMainContent()
}

export function openFolderPanel(folderId: string, anchor: TabSpanelAnchor): void {
  const slice = deps?.getSlice()
  if (!slice) {
    return
  }
  const folder = slice.folders.find((item) => item.id === folderId)
  if (!folder) {
    return
  }
  const window = currentWindow()
  if (!window) {
    return
  }
  const sameWindow = panelWindowId === window.id
  if (sameWindow && state.open && state.mode === 'folder' && state.folderId === folderId) {
    closeTabSpanel()
    return
  }
  showPanel(
    {
      open: true,
      mode: 'folder',
      folderId,
      spaceId: folder.spaceId,
      anchor
    },
    anchor,
    window
  )
}

export function openAllTabsPanel(spaceId: string, anchor: TabSpanelAnchor): void {
  const slice = deps?.getSlice()
  if (!slice || !slice.spaces.some((space) => space.id === spaceId)) {
    return
  }
  const window = currentWindow()
  if (!window) {
    return
  }
  const sameWindow = panelWindowId === window.id
  if (sameWindow && state.open && state.mode === 'all' && state.spaceId === spaceId) {
    closeTabSpanel()
    return
  }
  showPanel(
    {
      open: true,
      mode: 'all',
      folderId: null,
      spaceId,
      anchor
    },
    anchor,
    window
  )
}

export function closeTabSpanel(restoreFocus = true): void {
  clearBlurTimer()
  const wasOpen = state.open
  state = { ...state, open: false, anchor: null }
  detachPanel()
  if (wasOpen) {
    notifyView()
  }
  if (restoreFocus) {
    closeWithFocus()
  }
}

export function tabSpanelView(): TabSpanelView {
  let anchor: TabSpanelAnchor | null = null
  if (state.anchor) {
    anchor = { ...state.anchor }
  }
  return { ...state, anchor }
}

export function isTabSpanelOpen(): boolean {
  return state.open
}

export function nativeMenuOpened(): void {
  nativeMenusOpen += 1
  if (panelView && !panelView.webContents.isDestroyed() && panelView.webContents.isFocused()) {
    nativeMenusFromPanel += 1
  }
  clearBlurTimer()
}

export function nativeMenuClosed(): void {
  nativeMenusOpen = Math.max(0, nativeMenusOpen - 1)
  if (nativeMenusFromPanel > 0) {
    nativeMenusFromPanel -= 1
  }
  if (nativeMenusOpen > 0) {
    return
  }
  if (nativeMenusFromPanel > 0) {
    return
  }
  if (!state.open) {
    return
  }
  if (panelView && !panelView.webContents.isDestroyed() && attached) {
    panelView.webContents.focus()
    clearBlurTimer()
    return
  }
  scheduleBlurClose()
}

export function setupTabSpanel(ctx: FeatureContext, panelDeps: TabSpanelDeps): void {
  ctxRef = ctx
  deps = panelDeps
  ctx.events.on('window.closed', (payload) => {
    const data = payload as { windowId: number }
    if (panelWindowId === data.windowId) {
      panelWindowId = null
      destroyPanelView()
    }
  })
  ctx.layout.onChange(() => {
    if (!state.open || !ctxRef) {
      return
    }
    const layout = ctxRef.layout.compute()
    if (layout.htmlFullScreen) {
      closeTabSpanel(false)
    }
  })
}
