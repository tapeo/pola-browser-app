import { z } from 'zod'
import type { FeatureContext } from '@/shared/main/feature'
import { createBrowserWindow, withWindow } from '@/features/shell/main'
import { projectTabsForPersistence, tabsSchema, type TabsSlice } from './state'
import { TabManager, setTabManager, getTabManager, type FaviconCacheProvider } from './manager'
import { toggleDevTools } from './devtools'

export {
  getTabManager,
  type TabHooks,
  type PopupTabRequest,
  type PopupTabResult,
  type PopupTabHandler,
  type OpenUrlHandler,
  type FaviconCacheProvider
} from './manager'

let tabsHandle: { get(): TabsSlice; update(mutate: (draft: TabsSlice) => void): void } | null = null
let manager: TabManager | null = null

export function setFaviconCacheProvider(provider: FaviconCacheProvider): void {
  manager?.setFaviconCacheProvider(provider)
}

export function getTabsSlice(): TabsSlice {
  if (!tabsHandle) {
    return { tabs: {} }
  }
  return tabsHandle.get()
}

export function registerTabs(ctx: FeatureContext): void {
  const handle = ctx.store.register<TabsSlice>('tabs', {
    version: 1,
    schema: tabsSchema,
    createDefault: () => ({ tabs: {} }),
    project: projectTabsForPersistence
  })
  tabsHandle = handle
  manager = new TabManager(ctx, handle)
  setTabManager(manager)
  ctx.view.register(() => {
    const tabs = handle.get().tabs
    const result: Record<string, unknown> = {}
    for (const [tabId, record] of Object.entries(tabs)) {
      const { history: _history, ...viewRecord } = record
      result[tabId] = {
        record: viewRecord,
        inOtherWindow: manager?.isActiveInOtherWindow(tabId) ?? false,
        runtime: manager?.getRuntime(tabId) ?? {
          loaded: false,
          loading: false,
          canGoBack: false,
          canGoForward: false,
          audible: false,
          crashed: false,
          faviconPending: false,
          liveFavicon: ''
        },
        placement: null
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
      return await withWindow(window, () => ctx.commands.execute('tabs.activate', { tabId: args.tabId, force: true }, { source: 'ui' }))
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
  manager?.start()
}
