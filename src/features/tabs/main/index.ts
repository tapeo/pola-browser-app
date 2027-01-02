import { z } from 'zod'
import type { FeatureContext } from '@/shared/main/feature'
import { createBrowserWindow, getCurrentWindowId, getLastFocusedWindow, getPrimaryWindow, getWindowSlot, getWindows, isAppQuitting, isSharedWindowTabs, runWithWindowContext, withWindow } from '@/features/shell/main'
import { newId as newIdForClone } from '@/shared/common/ids'
import { getSavedWindow, saveWindowRecord } from '@/shared/main/windows-file'
import { projectTabsForPersistence, tabsSchema, type TabsSlice } from './state'
import {
  TabManager,
  setTabManager,
  getTabManager,
  getTabManagerForWindow,
  getTabManagers,
  notifyTabManagerCreated,
  removeTabManager,
  type FaviconCacheProvider
} from './manager'
import { toggleDevTools } from './devtools'

export {
  getTabManager,
  getTabManagerForWindow,
  getTabManagers,
  onTabManagerCreated,
  type TabHooks,
  type PopupTabRequest,
  type PopupTabResult,
  type PopupTabHandler,
  type OpenUrlHandler,
  type ProfileRoute,
  type FaviconCacheProvider
} from './manager'

type TabsHandle = { get(): TabsSlice; update(mutate: (draft: TabsSlice) => void): void }
const handlesByWindow = new Map<number, TabsHandle>()
const cloneMapsByWindow = new Map<number, Map<string, string>>()
let primaryTabsHandle: TabsHandle | null = null
let sharedManager: TabManager | null = null
let sharedMode: boolean | null = null

function cloneTabsSlice(source: TabsSlice): { cloned: TabsSlice; mapping: Map<string, string> } {
  const mapping = new Map<string, string>()
  const cloned: TabsSlice = { tabs: {} }
  for (const [oldId, record] of Object.entries(source.tabs)) {
    if (record.previewOf) {
      continue
    }
    const newId = newIdForClone('tb')
    mapping.set(oldId, newId)
    cloned.tabs[newId] = { ...structuredClone(record), id: newId, history: null }
  }
  return { cloned, mapping }
}

export function setFaviconCacheProvider(provider: FaviconCacheProvider): void {
  for (const manager of getTabManagers()) {
    manager.setFaviconCacheProvider(provider)
  }
}

export function getTabsSlice(): TabsSlice {
  const handle = handlesByWindow.get(getCurrentWindowId())
  if (!handle) {
    return { tabs: {} }
  }
  return handle.get()
}

export function findTabManagerByContentsId(contentsId: number): { manager: TabManager; tabId: string } | null {
  for (const manager of getTabManagers()) {
    const tabId = manager.findTabIdByWebContentsId(contentsId)
    if (tabId) {
      return { manager, tabId }
    }
  }
  return null
}

// Runs fn for the tab that owns the given webContents, inside that tab's window context.
// Use it for anything triggered by a page, IPC message or webContents event: those carry no
// window of their own, so getTabManager() would fall back to the focused window (or throw).
// Returns null when no tab owns the contents.
export function withOwnerTab<T>(contentsId: number, fn: (manager: TabManager, tabId: string) => T): T | null {
  const owner = findTabManagerByContentsId(contentsId)
  if (!owner) {
    return null
  }
  return runWithWindowContext(owner.manager.getOwnerWindowId(owner.tabId), () => fn(owner.manager, owner.tabId))
}

export function getCloneTabIdMap(targetWindowId: number): Map<string, string> | null {
  return cloneMapsByWindow.get(targetWindowId) ?? null
}

function makeSecondaryTabsHandle(ctx: FeatureContext, slot: string, initial: TabsSlice): TabsHandle {
  const data: TabsSlice = initial
  return {
    get: () => data,
    update: (mutate) => {
      mutate(data)
      saveWindowRecord(slot, { tabs: projectTabsForPersistence(structuredClone(data)) })
      ctx.ui.notify()
    }
  }
}

function attachSharedWindow(ctx: FeatureContext, windowId: number): void {
  const primary = primaryTabsHandle
  if (!primary) {
    return
  }
  let manager = sharedManager
  if (!manager) {
    const created = new TabManager(ctx, primary, windowId)
    sharedManager = created
    notifyTabManagerCreated(created, windowId)
    manager = created
  } else if (!manager.isWindowAttached(windowId)) {
    manager.attachWindow(windowId)
  }
  handlesByWindow.set(windowId, primary)
  setTabManager(manager, windowId)
}

function pickKeptWindow(): Electron.BrowserWindow | null {
  const windows = getWindows().filter((window) => getWindowSlot(window.id) !== null)
  if (windows.length === 0) {
    return null
  }
  const primaryWindow = getPrimaryWindow()
  if (primaryWindow && windows.some((window) => window.id === primaryWindow.id)) {
    return primaryWindow
  }
  const lastFocused = getLastFocusedWindow()
  if (lastFocused && windows.some((window) => window.id === lastFocused.id)) {
    return lastFocused
  }
  return windows[0]
}

function enableSharedTabs(ctx: FeatureContext): void {
  const primary = primaryTabsHandle
  const home = pickKeptWindow()
  if (!primary || !home) {
    return
  }
  const windows = getWindows().filter((window) => getWindowSlot(window.id) !== null)
  const homeId = home.id
  const existingHomeManager = getTabManagerForWindow(homeId)
  const homeManager = existingHomeManager ?? new TabManager(ctx, primary, homeId)
  const homeHandle = handlesByWindow.get(homeId)
  if (homeHandle && homeHandle !== primary) {
    const snapshot = structuredClone(homeHandle.get())
    primary.update((draft) => {
      draft.tabs = snapshot.tabs
    })
    homeManager.setTabsHandle(primary)
  }
  handlesByWindow.set(homeId, primary)
  if (!homeManager.isWindowAttached(homeId)) {
    homeManager.attachWindow(homeId)
  }
  setTabManager(homeManager, homeId)
  for (const window of windows) {
    const id = window.id
    if (id === homeId) {
      continue
    }
    const oldManager = getTabManagerForWindow(id)
    if (oldManager && oldManager !== homeManager) {
      withWindow(id, () => oldManager.prepareClose())
    }
    removeTabManager(id)
    homeManager.attachWindow(id)
    handlesByWindow.set(id, primary)
    setTabManager(homeManager, id)
    cloneMapsByWindow.delete(id)
  }
  sharedManager = homeManager
  ctx.ui.notify()
}

function disableSharedTabs(ctx: FeatureContext): void {
  const manager = sharedManager
  const primary = primaryTabsHandle
  const keep = pickKeptWindow()
  if (!manager || !primary || !keep) {
    sharedManager = null
    return
  }
  const keepId = keep.id
  const windows = getWindows().filter((window) => getWindowSlot(window.id) !== null)
  for (const window of windows) {
    const id = window.id
    if (id === keepId) {
      continue
    }
    manager.detachWindow(id)
    const slot = getWindowSlot(id) ?? `w${id}`
    const { cloned, mapping } = cloneTabsSlice(primary.get())
    cloneMapsByWindow.set(id, mapping)
    const handle = makeSecondaryTabsHandle(ctx, slot, cloned)
    handlesByWindow.set(id, handle)
    saveWindowRecord(slot, { tabs: projectTabsForPersistence(structuredClone(cloned)) })
    const isolated = new TabManager(ctx, handle, id)
    setTabManager(isolated, id)
    notifyTabManagerCreated(isolated, id)
  }
  sharedManager = null
  ctx.ui.notify()
}

export function registerTabs(ctx: FeatureContext): void {
  const primary = ctx.store.register<TabsSlice>('tabs', {
    version: 1,
    schema: tabsSchema,
    createDefault: () => ({ tabs: {} }),
    project: projectTabsForPersistence
  })
  primaryTabsHandle = primary

  ctx.events.on('settings.updated', (payload) => {
    const patch = payload as { sharedWindowTabs?: boolean }
    if (patch.sharedWindowTabs === undefined) {
      return
    }
    const next = patch.sharedWindowTabs === true
    const previous = sharedMode === true
    sharedMode = next
    if (next === previous) {
      return
    }
    if (next) {
      enableSharedTabs(ctx)
    } else {
      disableSharedTabs(ctx)
    }
  })

  ctx.events.on('window.created', (payload) => {
    const data = payload as {
      windowId: number
      slot: string
      isPrimary: boolean
      fromWindowId?: number | null
      restored?: boolean
    }
    if (sharedMode === null) {
      sharedMode = isSharedWindowTabs()
    }
    if (sharedMode) {
      attachSharedWindow(ctx, data.windowId)
      return
    }
    if (data.isPrimary) {
      handlesByWindow.set(data.windowId, primary)
      const manager = new TabManager(ctx, primary, data.windowId)
      setTabManager(manager, data.windowId)
      notifyTabManagerCreated(manager, data.windowId)
      return
    }
    let initial: TabsSlice = { tabs: {} }
    if (data.restored) {
      const saved = getSavedWindow(data.slot)?.tabs
      if (saved) {
        const parsed = tabsSchema.safeParse(saved)
        if (parsed.success) {
          initial = parsed.data
        }
      }
    } else {
      const sourceHandle =
        (data.fromWindowId ? handlesByWindow.get(data.fromWindowId) : undefined) ?? primary
      const { cloned, mapping } = cloneTabsSlice(sourceHandle.get())
      cloneMapsByWindow.set(data.windowId, mapping)
      initial = cloned
    }
    const handle = makeSecondaryTabsHandle(ctx, data.slot, initial)
    handlesByWindow.set(data.windowId, handle)
    const manager = new TabManager(ctx, handle, data.windowId)
    setTabManager(manager, data.windowId)
    notifyTabManagerCreated(manager, data.windowId)
  })

  ctx.events.on('active-tab-changed', (payload) => {
    const data = payload as { tabId: string | null; windowId?: number }
    const windowId = data.windowId ?? getCurrentWindowId()
    withWindow(windowId, () => {
      getTabManagerForWindow(windowId)?.applyActiveTab(data.tabId)
    })
  })
  ctx.layout.onChange(() => {
    getTabManagerForWindow(getCurrentWindowId())?.applyBounds()
  })
  ctx.events.on('window.before-close', (payload) => {
    const data = payload as { windowId: number }
    withWindow(data.windowId, () => {
      const manager = getTabManagerForWindow(data.windowId)
      if (!manager) {
        return
      }
      if (sharedMode && manager === sharedManager && manager.isWindowAttached(data.windowId)) {
        if (manager.attachedWindowCount() > 1) {
          manager.detachWindow(data.windowId)
        } else {
          manager.prepareClose()
          sharedManager = null
        }
        return
      }
      manager.prepareClose()
    })
  })
  ctx.events.on('window.closed', (payload) => {
    const data = payload as { windowId: number }
    const manager = getTabManagerForWindow(data.windowId)
    if (manager && manager === sharedManager) {
      if (sharedManager.isWindowAttached(data.windowId)) {
        const remaining = getWindows().filter((window) => window.id !== data.windowId && !window.isDestroyed()).length
        if (remaining > 0 && !isAppQuitting()) {
          sharedManager.detachWindow(data.windowId)
        } else {
          sharedManager.prepareClose()
          sharedManager = null
        }
      }
    } else {
      manager?.prepareClose()
    }
    removeTabManager(data.windowId)
    handlesByWindow.delete(data.windowId)
    cloneMapsByWindow.delete(data.windowId)
  })

  ctx.view.register(() => {
    const handle = handlesByWindow.get(getCurrentWindowId())
    const tabs = handle ? handle.get().tabs : {}
    const manager = getTabManagerForWindow(getCurrentWindowId()) ?? undefined
    const result: Record<string, unknown> = {}
    for (const [tabId, record] of Object.entries(tabs)) {
      const { history: _history, ...viewRecord } = record
      result[tabId] = {
        record: viewRecord,
        runtime: manager?.getRuntime(tabId) ?? {
          loaded: false,
          loading: false,
          navigating: false,
          navigationStartedAt: 0,
          navigationEndedAt: null,
          interrupted: false,
          error: null,
          canGoBack: false,
          canGoForward: false,
          audible: false,
          crashed: false,
          faviconPending: false,
          liveFavicon: ''
        },
        placement: null,
        inOtherWindow: manager?.isActiveInOtherWindow(tabId) ?? false
      }
    }
    return {
      tabs: result,
      activeWebContentsId: manager?.getActiveWebContents()?.id ?? null,
      panelTabId: manager?.getDockedTabId() ?? null
    }
  })

  ctx.commands.register({
    id: 'tabs.openInNewWindow',
    title: 'Open in new window',
    category: 'Tabs',
    scope: 'any',
    schema: z.object({ tabId: z.string() }),
    run: async (args) => {
      const window = createBrowserWindow(ctx)
      if (!window) {
        return false
      }
      if (sharedMode) {
        return await runWithWindowContext(window.id, () =>
          ctx.commands.execute('tabs.activate', { tabId: args.tabId, force: true }, { source: 'ui' })
        )
      }
      const mapped = getCloneTabIdMap(window.id)?.get(args.tabId)
      if (mapped) {
        return await runWithWindowContext(window.id, () =>
          ctx.commands.execute('tabs.activate', { tabId: mapped }, { source: 'ui' })
        )
      }
      return true
    }
  })
  ctx.commands.register({
    id: 'tabs.reload',
    title: 'Reload',
    category: 'Navigation',
    defaultKeys: 'Cmd+R',
    scope: 'browser',
    schema: z.object({ tabId: z.string().optional() }).optional(),
    run: (args) => {
      const tabId = args?.tabId ?? getTabManager().getActiveTabId()
      if (!tabId) {
        return false
      }
      getTabManager().reload(tabId, false)
      return true
    }
  })

  ctx.commands.register({
    id: 'tabs.hardReload',
    title: 'Hard reload',
    category: 'Navigation',
    defaultKeys: 'Shift+Cmd+R',
    scope: 'browser',
    schema: z.object({ tabId: z.string().optional() }).optional(),
    run: (args) => {
      const tabId = args?.tabId ?? getTabManager().getActiveTabId()
      if (!tabId) {
        return false
      }
      getTabManager().reload(tabId, true)
      return true
    }
  })

  ctx.commands.register({
    id: 'tabs.back',
    title: 'Back',
    category: 'Navigation',
    defaultKeys: 'Cmd+[',
    scope: 'browser',
    schema: z.object({ tabId: z.string().optional() }).optional(),
    run: (args) => {
      const manager = getTabManager()
      const tabId = args?.tabId ?? manager.getActiveTabId()
      if (!tabId) {
        return false
      }
      return manager.goBack(tabId)
    }
  })

  ctx.commands.register({
    id: 'tabs.forward',
    title: 'Forward',
    category: 'Navigation',
    defaultKeys: 'Cmd+]',
    scope: 'browser',
    schema: z.object({ tabId: z.string().optional() }).optional(),
    run: (args) => {
      const manager = getTabManager()
      const tabId = args?.tabId ?? manager.getActiveTabId()
      if (!tabId) {
        return false
      }
      return manager.goForward(tabId)
    }
  })

  ctx.commands.register({
    id: 'tabs.stop',
    title: 'Stop loading',
    category: 'Navigation',
    scope: 'browser',
    schema: z.undefined(),
    run: () => {
      const wc = getTabManager().getActiveWebContents()
      if (!wc) {
        return false
      }
      wc.stop()
      return true
    }
  })

  ctx.commands.register({
    id: 'tabs.zoomIn',
    title: 'Zoom in',
    category: 'Navigation',
    defaultKeys: ['Cmd+=', 'Shift+Cmd+='],
    scope: 'browser',
    schema: z.undefined(),
    run: () => {
      const wc = getTabManager().getActiveWebContents()
      if (!wc) {
        return false
      }
      wc.setZoomLevel(Math.min(wc.getZoomLevel() + 0.5, 5))
      return true
    }
  })

  ctx.commands.register({
    id: 'tabs.zoomOut',
    title: 'Zoom out',
    category: 'Navigation',
    defaultKeys: 'Cmd+-',
    scope: 'browser',
    schema: z.undefined(),
    run: () => {
      const wc = getTabManager().getActiveWebContents()
      if (!wc) {
        return false
      }
      wc.setZoomLevel(Math.max(wc.getZoomLevel() - 0.5, -3))
      return true
    }
  })

  ctx.commands.register({
    id: 'tabs.zoomReset',
    title: 'Actual size',
    category: 'Navigation',
    defaultKeys: 'Cmd+0',
    scope: 'browser',
    schema: z.undefined(),
    run: () => {
      const wc = getTabManager().getActiveWebContents()
      if (!wc) {
        return false
      }
      wc.setZoomLevel(0)
      return true
    }
  })

  ctx.commands.register({
    id: 'tabs.devtools',
    title: 'Developer tools',
    category: 'Navigation',
    defaultKeys: 'Alt+Cmd+I',
    scope: 'browser',
    schema: z.undefined(),
    run: () => toggleDevTools(getTabManager().getActiveWebContents())
  })

  ctx.commands.register({
    id: 'tabs.inspectDevtools',
    title: 'Inspect active tab',
    category: 'Navigation',
    schema: z.undefined(),
    run: () => {
      const wc = getTabManager().getActiveWebContents()
      if (!wc) {
        return null
      }
      return { id: wc.id }
    }
  })

  ctx.commands.register({
    id: 'tabs.reloadIcon',
    title: 'Reload icon',
    category: 'Tabs',
    schema: z.object({ tabId: z.string() }),
    run: (args: { tabId: string }) => getTabManager().reloadIcon(args.tabId)
  })
}

export function startTabs(): void {
  return
}
