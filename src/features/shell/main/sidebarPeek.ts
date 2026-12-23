import { WebContentsView, screen } from 'electron'
import type { BrowserWindow, WebContents } from 'electron'
import { attachView, detachView, getCurrentWindowId, getViewWindow, getWindowById } from './index'
import { z } from 'zod'
import { SIDEBAR_PEEK_CLOSE_DELAY_MS } from '@/shared/common/constants'
import type { FeatureContext } from '@/shared/main/feature'
import { shellWindowDriver } from './platform'
import { isInPeekZone, shouldEndPeek, sidebarEdgeBounds } from './sidebarPeekBounds'

const PEEK_POLL_MS = 100

export interface SidebarPeekDeps {
  getWindow(): BrowserWindow | null
  isHtmlFullScreen(): boolean
  isSidebarVisible(): boolean
  preloadPath(): string
  loadEdgeRenderer(contents: WebContents): void
  registerRenderer(contents: WebContents): () => void
  focusMainContent(): void
}

let ctxRef: FeatureContext | null = null
let depsRef: SidebarPeekDeps | null = null
let edgeView: WebContentsView | null = null
let unregisterEdgeContents: (() => void) | null = null
let peeking = false
let pollTimer: ReturnType<typeof setInterval> | null = null
let closeTimer: ReturnType<typeof setTimeout> | null = null
let outsideSince: number | null = null
let pointerInside = false
let peekWindowId: number | null = null

export function isSidebarPeeking(): boolean {
  return peeking
}

function keepPeeking(): boolean {
  if (!ctxRef || !depsRef) {
    return false
  }
  const window = depsRef.getWindow()
  if (!window || window.isDestroyed()) {
    return false
  }
  if (depsRef.isHtmlFullScreen()) {
    return false
  }
  if (depsRef.isSidebarVisible()) {
    return false
  }
  return true
}

function edgeEligible(): boolean {
  if (!keepPeeking()) {
    return false
  }
  if (ctxRef && ctxRef.layout.isSidebarHeld()) {
    return false
  }
  return true
}

function peekWindow(): BrowserWindow | null {
  if (peekWindowId !== null) {
    const owner = getWindowById(peekWindowId)
    if (owner) {
      return owner
    }
  }
  return depsRef?.getWindow() ?? null
}

function destroyEdgeView(): void {
  const view = edgeView
  if (!view) {
    return
  }
  edgeView = null
  if (unregisterEdgeContents) {
    unregisterEdgeContents()
    unregisterEdgeContents = null
  }
  detachView(view)
  try {
    if (!view.webContents.isDestroyed()) {
      view.webContents.close()
    }
  } catch (error) {
    console.warn('[pola] sidebar edge close failed', error)
  }
}

function ensureEdgeView(): WebContentsView | null {
  if (edgeView && !edgeView.webContents.isDestroyed()) {
    return edgeView
  }
  if (edgeView) {
    destroyEdgeView()
  }
  if (!depsRef) {
    return null
  }
  const window = peekWindow()
  if (!window || window.isDestroyed()) {
    return null
  }
  const created = new WebContentsView({
    webPreferences: {
      preload: depsRef.preloadPath(),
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
  created.webContents.on('focus', () => {
    depsRef?.focusMainContent()
  })
  created.webContents.on('render-process-gone', () => {
    if (edgeView !== created) {
      return
    }
    destroyEdgeView()
  })
  unregisterEdgeContents = depsRef.registerRenderer(created.webContents)
  peekWindowId = window.id
  edgeView = created
  depsRef.loadEdgeRenderer(created.webContents)
  return created
}

function applyEdgeLayout(): void {
  if (!ctxRef || !depsRef) {
    return
  }
  if (peekWindowId !== null && peekWindowId !== getCurrentWindowId()) {
    return
  }
  const window = peekWindow()
  if (!window || window.isDestroyed()) {
    return
  }
  const layout = ctxRef.layout.compute()
  const bounds = sidebarEdgeBounds(layout, ctxRef.layout.getSidebarPosition(), edgeEligible())
  if (!bounds) {
    if (
      edgeView &&
      !edgeView.webContents.isDestroyed() &&
      (getViewWindow(edgeView)?.id ?? getCurrentWindowId()) === getCurrentWindowId()
    ) {
      edgeView.setVisible(false)
    }
    return
  }
  const view = ensureEdgeView()
  if (!view) {
    return
  }
  attachView(view, window)
  view.setBounds(bounds)
  view.setVisible(true)
}

function stopPoll(): void {
  if (pollTimer !== null) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}

function clearCloseTimer(): void {
  if (closeTimer !== null) {
    clearTimeout(closeTimer)
    closeTimer = null
  }
}

function schedulePeekClose(): void {
  clearCloseTimer()
  closeTimer = setTimeout(() => {
    closeTimer = null
    const window = depsRef?.getWindow()
    if (!window || window.isDestroyed()) {
      endPeek()
      return
    }
    if (window.webContents.isFocused() && !pointerInside) {
      schedulePeekClose()
      return
    }
    if (!pointerInside) {
      endPeek()
    }
  }, SIDEBAR_PEEK_CLOSE_DELAY_MS)
}

function setPointerInside(inside: boolean): void {
  if (!peeking) {
    return
  }
  pointerInside = inside
  if (inside) {
    clearCloseTimer()
    return
  }
  schedulePeekClose()
}

function endPeek(): void {
  stopPoll()
  clearCloseTimer()
  outsideSince = null
  pointerInside = false
  if (!peeking) {
    return
  }
  peeking = false
  ctxRef?.layout.setSidebarHold('peek', false)
  ctxRef?.ui.notify()
}

function pollPeek(): void {
  if (!ctxRef || !depsRef || !peeking) {
    stopPoll()
    return
  }
  const window = peekWindow()
  if (!window || window.isDestroyed()) {
    endPeek()
    return
  }
  const cursor = screen.getCursorScreenPoint()
  const contentBounds = window.getContentBounds()
  const layout = ctxRef.layout.compute()
  const inside = isInPeekZone(cursor, contentBounds, layout, ctxRef.layout.getSidebarPosition())
  const sidebarFocused = window.webContents.isFocused()
  const result = shouldEndPeek({ inside, sidebarFocused, outsideSince, now: Date.now() })
  outsideSince = result.outsideSince
  if (result.end) {
    endPeek()
  }
}

function startPeek(): boolean {
  if (!ctxRef || !depsRef || peeking) {
    return false
  }
  if (!edgeEligible()) {
    return false
  }
  peeking = true
  peekWindowId = getCurrentWindowId()
  outsideSince = null
  pointerInside = false
  ctxRef.layout.setSidebarHold('peek', true)
  ctxRef.ui.notify()
  stopPoll()
  clearCloseTimer()
  if (shellWindowDriver.supportsGlobalCursor()) {
    pollTimer = setInterval(pollPeek, PEEK_POLL_MS)
  }
  return true
}

export function onSidebarPeekSettingsChange(): void {
  if (peeking && !keepPeeking()) {
    endPeek()
  }
  applyEdgeLayout()
}

export function setupSidebarPeek(ctx: FeatureContext, deps: SidebarPeekDeps): void {
  ctxRef = ctx
  depsRef = deps
  ctx.commands.register({
    id: 'shell.peekSidebar',
    title: 'Peek sidebar',
    category: 'Pola',
    schema: z.object({}),
    run: () => startPeek()
  })
  ctx.commands.register({
    id: 'shell.setSidebarPeekPresence',
    title: 'Update sidebar peek pointer',
    category: 'Pola',
    scope: 'any',
    schema: z.object({ inside: z.boolean() }),
    run: (args) => {
      setPointerInside(args.inside)
      return true
    }
  })
  ctx.layout.onChange(() => {
    applyEdgeLayout()
  })
  ctx.events.on('window.closed', (payload) => {
    const windowId = (payload as { windowId: number }).windowId
    if (peekWindowId === windowId) {
      endPeek()
      destroyEdgeView()
      peekWindowId = null
    }
  })
  const window = deps.getWindow()
  if (window && !window.isDestroyed()) {
    window.on('blur', () => endPeek())
    window.on('closed', () => {
      endPeek()
      edgeView = null
      unregisterEdgeContents = null
    })
  }
  applyEdgeLayout()
}
