import { WebContentsView, app, webContents } from 'electron'
import { z } from 'zod'
import type { FeatureContext } from '@/shared/main/feature'
import type { TabDragEvent } from '@/shared/common/types'
import {
  attachView,
  barePreloadPath,
  detachView,
  focusMainContent,
  getCurrentWindowId,
  getMainWindow,
  getSettings,
  loadRendererContents,
  registerRendererContents
} from '@/features/shell/main'
import { getTabManager, getTabsSlice } from '@/features/tabs/main'
import { tabDropBounds, type TabDropZones } from './tabDropBounds'

export interface TabDropHost {
  activateTab(tabId: string): void
}

let ctxRef: FeatureContext | null = null
let hostRef: TabDropHost | null = null
let dropView: WebContentsView | null = null
let unregisterDropContents: (() => void) | null = null
let dropViewAttached = false
let dragTabId: string | null = null
let dragWindowId: number | null = null
let currentEvent: TabDragEvent | null = null
let lastKey = ''
let lastFocusedContents: Electron.WebContents | null = null
let focusTrackingStarted = false
let windowClosedListener: (() => void) | null = null
let overlayRaiseScheduled = false

function trackFocus(contents: Electron.WebContents): void {
  contents.on('focus', () => {
    if (dropView && contents === dropView.webContents) {
      return
    }
    lastFocusedContents = contents
  })
}

function startFocusTracking(): void {
  if (focusTrackingStarted) {
    return
  }
  focusTrackingStarted = true
  app.on('web-contents-created', (_event, contents) => {
    trackFocus(contents)
  })
  for (const contents of webContents.getAllWebContents()) {
    trackFocus(contents)
  }
}

function restoreFocus(): void {
  const target = lastFocusedContents
  if (target && !target.isDestroyed() && (!dropView || target !== dropView.webContents)) {
    target.focus()
    return
  }
  focusMainContent()
}

function destroyDropView(): void {
  const view = dropView
  if (!view) {
    dropViewAttached = false
    return
  }
  dropView = null
  dropViewAttached = false
  if (unregisterDropContents) {
    unregisterDropContents()
    unregisterDropContents = null
  }
  detachView(view)
  try {
    if (!view.webContents.isDestroyed()) {
      view.webContents.close()
    }
  } catch (error) {
    console.warn('[pola] tab drop view close failed', error)
  }
}

function detachDropView(): void {
  const view = dropView
  if (!view || view.webContents.isDestroyed()) {
    dropViewAttached = false
    return
  }
  view.setVisible(false)
  view.setBounds({ x: 0, y: 0, width: 0, height: 0 })
  if (dropViewAttached) {
    detachView(view)
  }
  dropViewAttached = false
}

function ensureDropView(): WebContentsView | null {
  if (dropView && !dropView.webContents.isDestroyed()) {
    return dropView
  }
  if (dropView) {
    destroyDropView()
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
  created.setBounds({ x: 0, y: 0, width: 0, height: 0 })
  created.setVisible(false)
  dropViewAttached = true
  created.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  created.webContents.on('render-process-gone', () => {
    if (dropView !== created) {
      return
    }
    destroyDropView()
    endTabDrag()
  })
  created.webContents.on('did-finish-load', () => {
    if (dropView !== created) {
      return
    }
    if (dragTabId === null) {
      detachDropView()
      return
    }
    if (currentEvent) {
      created.webContents.send('pola:ui', currentEvent)
    }
  })
  unregisterDropContents = registerRendererContents(created.webContents)
  dropView = created
  dropViewAttached = true
  loadRendererContents(created.webContents, 'tabdrop')
  return created
}

function detachDragWindow(): void {
  const window = getMainWindow()
  if (!window || window.isDestroyed()) {
    windowClosedListener = null
    return
  }
  if (windowClosedListener) {
    window.off('closed', windowClosedListener)
  }
  windowClosedListener = null
}

function attachDragWindow(): void {
  const window = getMainWindow()
  if (!window || window.isDestroyed()) {
    return
  }
  detachDragWindow()
  const onEnd = () => {
    endTabDrag(true)
  }
  windowClosedListener = onEnd
  window.on('closed', onEnd)
}

function emitDrag(zones: TabDropZones): void {
  if (!ctxRef || dragTabId === null) {
    return
  }
  const event: TabDragEvent = {
    type: 'tab-drag',
    active: true,
    tabId: dragTabId,
    main: zones.main,
    panel: zones.panel,
    panelMode: zones.panelMode
  }
  currentEvent = event
  const key = JSON.stringify(event)
  if (key === lastKey) {
    return
  }
  lastKey = key
  ctxRef.ui.push(event)
}

function raiseOverlayIfCovered(): void {
  if (!ctxRef || dragTabId === null || !dropView || !dropViewAttached) {
    return
  }
  if (dropView.webContents.isDestroyed()) {
    return
  }
  const window = getMainWindow()
  if (!window || window.isDestroyed()) {
    return
  }
  const children = [...(window.contentView.children as Electron.View[])]
  const top = children[children.length - 1]
  if (top === dropView) {
    return
  }
  attachView(dropView, window)
}

function scheduleOverlayRaise(): void {
  if (overlayRaiseScheduled) {
    return
  }
  overlayRaiseScheduled = true
  setImmediate(() => {
    overlayRaiseScheduled = false
    raiseOverlayIfCovered()
  })
}

function refreshDrag(raise = false): void {
  if (!ctxRef || dragTabId === null) {
    return
  }
  if (dragWindowId !== null && dragWindowId !== getCurrentWindowId()) {
    return
  }
  const zones = tabDropBounds(ctxRef.layout.compute(), ctxRef.layout.getSidebarPosition())
  if (!zones) {
    endTabDrag(true)
    return
  }
  const view = ensureDropView()
  const window = getMainWindow()
  if (!view || !window || window.isDestroyed()) {
    endTabDrag(true)
    return
  }
  if (raise || !dropViewAttached) {
    attachView(view, window)
    dropViewAttached = true
  } else {
    scheduleOverlayRaise()
  }
  view.setBounds(zones.overlay)
  view.setVisible(true)
  emitDrag(zones)
}

function endTabDrag(restore = false): void {
  const wasActive = dragTabId !== null
  dragTabId = null
  dragWindowId = null
  currentEvent = null
  lastKey = ''
  detachDragWindow()
  detachDropView()
  ctxRef?.layout.setSidebarHold('tab-drag', false)
  if (wasActive) {
    ctxRef?.ui.push({
      type: 'tab-drag',
      active: false,
      tabId: null,
      main: null,
      panel: null,
      panelMode: 'closed'
    })
    getTabManager().refreshVisibleViews()
  }
  if (wasActive && restore) {
    restoreFocus()
  }
}

function focusTab(tabId: string): void {
  const manager = getTabManager()
  const contents = manager.getWebContents(tabId)
  if (contents && !contents.isDestroyed()) {
    contents.focus()
    return
  }
  focusMainContent()
}

function focusDockedTabWhenReady(tabId: string): void {
  let settled = false
  let unsubscribe: (() => void) | null = null
  const stop = () => {
    if (!unsubscribe) {
      return
    }
    unsubscribe()
    unsubscribe = null
  }
  const focusIfReady = (): boolean => {
    const manager = getTabManager()
    if (manager.getDockedTabId() !== tabId) {
      return true
    }
    const layout = ctxRef?.layout.compute()
    if (!layout || !layout.panelView) {
      if (layout && layout.targetRightWidth <= 0) {
        return true
      }
      return false
    }
    setImmediate(() => {
      const current = getTabManager()
      if (current.getDockedTabId() !== tabId) {
        return
      }
      const contents = current.getWebContents(tabId)
      if (contents && !contents.isDestroyed()) {
        contents.focus()
        return
      }
      focusMainContent()
    })
    return true
  }
  const onChange = () => {
    if (settled) {
      return
    }
    if (!focusIfReady()) {
      return
    }
    settled = true
    stop()
  }
  if (focusIfReady()) {
    settled = true
    return
  }
  unsubscribe = ctxRef?.layout.onChange(onChange) ?? null
}

export function setupTabDrop(ctx: FeatureContext, host: TabDropHost): void {
  ctxRef = ctx
  hostRef = host
  startFocusTracking()
  ctx.layout.onChange(() => {
    if (dragTabId !== null) {
      refreshDrag(false)
    }
  })
  ctx.events.on('window.closed', (payload) => {
    if (dragWindowId !== null && dragWindowId === (payload as { windowId: number }).windowId) {
      endTabDrag()
    }
  })
  ctx.events.on('tab.closed', (payload) => {
    const data = payload as { tabId?: string }
    if (dragTabId !== null && data.tabId === dragTabId) {
      endTabDrag(true)
    }
  })
  ctx.commands.register({
    id: 'spaces.tabDragStart',
    title: 'Start dragging a tab to the browser areas',
    category: 'Spaces',
    scope: 'any',
    schema: z.object({ tabId: z.string() }),
    run: (args) => {
      if (!getTabsSlice().tabs[args.tabId]) {
        return false
      }
      const zones = tabDropBounds(ctx.layout.compute(), ctx.layout.getSidebarPosition())
      if (!zones) {
        return false
      }
      if (dragTabId !== null) {
        endTabDrag()
      }
      if (getSettings().tabLayout !== 'top') {
        ctx.layout.setSidebarHold('tab-drag', true)
      }
      dragTabId = args.tabId
      dragWindowId = getCurrentWindowId()
      attachDragWindow()
      refreshDrag(true)
      return dragTabId !== null
    }
  })
  ctx.commands.register({
    id: 'spaces.tabDragDrop',
    title: 'Drop a dragged tab on the browser areas',
    category: 'Spaces',
    scope: 'any',
    schema: z.object({ tabId: z.string().optional(), target: z.enum(['main', 'panel']) }),
    run: async (args) => {
      const tabId = args.tabId ?? dragTabId
      endTabDrag()
      if (!tabId || !getTabsSlice().tabs[tabId]) {
        return false
      }
      const manager = getTabManager()
      if (args.target === 'main') {
        hostRef?.activateTab(tabId)
        focusTab(tabId)
        ctx.events.emit('tab.dropped', { tabId, target: 'main' })
        return true
      }
      const result = await ctx.commands.execute(
        'tabs.showInPanel',
        { tabId, openPanel: true },
        { source: 'spaces' }
      )
      manager.refreshVisibleViews()
      if (!result.ok || result.result !== true) {
        return false
      }
      if (manager.getDockedTabId() === tabId) {
        focusDockedTabWhenReady(tabId)
      } else {
        focusMainContent()
      }
      ctx.events.emit('tab.dropped', { tabId, target: 'panel' })
      return true
    }
  })
  ctx.commands.register({
    id: 'spaces.tabDragPrepare',
    title: 'Prepare the tab drop overlay',
    category: 'Spaces',
    scope: 'any',
    schema: z.object({}),
    run: () => {
      if (dragTabId !== null) {
        return true
      }
      return ensureDropView() !== null
    }
  })
  ctx.commands.register({
    id: 'spaces.tabDragSync',
    title: 'Resend the active tab drag state',
    category: 'Spaces',
    scope: 'any',
    schema: z.object({}),
    run: () => {
      if (!ctxRef || dragTabId === null || !currentEvent) {
        return false
      }
      ctxRef.ui.push(currentEvent)
      return true
    }
  })
  ctx.commands.register({
    id: 'spaces.tabDragEnd',
    title: 'End dragging a tab',
    category: 'Spaces',
    scope: 'any',
    schema: z.object({}),
    run: () => {
      const wasActive = dragTabId !== null
      endTabDrag(wasActive)
      return true
    }
  })
}
