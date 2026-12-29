import { t } from '@/shared/main/i18n'
import { WebContentsView } from 'electron'
import { z } from 'zod'
import { PANEL_MAX_WIDTH, PANEL_MIN_WIDTH } from '@/shared/common/constants'
import type { PanelState } from '@/shared/common/types'
import type { FeatureContext } from '@/shared/main/feature'
import { attachView, detachView, getCurrentWindowId, getMainWindow, getSettings, getViewWindow, isHtmlFullScreen, withWindow } from '@/features/shell/main'
import { getSavedWindow, saveWindowRecord } from '@/shared/main/windows-file'
import { searchHomeUrl } from '@/shared/common/url'
import { registrableSite } from '@/shared/common/site'
import {
  ensureIdentityReady,
  getProfile,
  getSession,
  isIdentityReady,
  profileIdentityArguments,
  resolveProfileId
} from '@/features/profiles/main'
import { applyResizerLayout, endResize, setupResizer, startResize } from './resizer'

const panelSchema = z.object({
  url: z.string(),
  profileId: z.string().nullable(),
  width: z.number(),
  open: z.boolean()
})

interface PanelWindowState {
  handle: { get(): PanelState; update(mutate: (draft: PanelState) => void): void } | null
  view: WebContentsView | null
  viewProfileId: string | null
  dockedTabId: string | null
}

let ctxRef: FeatureContext | null = null
const states = new Map<number, PanelWindowState>()

function dockedTabId(): string | null {
  return pc().dockedTabId
}

function pc(): PanelWindowState {
  const id = getCurrentWindowId()
  let state = states.get(id)
  if (!state) {
    state = { handle: null, view: null, viewProfileId: null, dockedTabId: null }
    states.set(id, state)
  }
  return state
}

function getPanel(): PanelState {
  const handle = pc().handle
  if (!handle) {
    return { url: '', profileId: null, width: 400, open: false }
  }
  return handle.get()
}

function defaultPanelUrl(): string {
  const settings = getSettings()
  return searchHomeUrl(settings.searchEngine, settings.customSearchUrl)
}

function panelUrl(panel: PanelState = getPanel()): string {
  return panel.url || defaultPanelUrl()
}

function clampWidth(width: number): number {
  return Math.round(Math.max(PANEL_MIN_WIDTH, Math.min(PANEL_MAX_WIDTH, width)))
}

function destroyView(): void {
  const state = pc()
  const view = state.view
  if (!view) {
    return
  }
  detachView(view)
  try {
    if (!view.webContents.isDestroyed()) {
      view.webContents.close()
    }
  } catch {
    state.view = null
    state.viewProfileId = null
    return
  }
  state.view = null
  state.viewProfileId = null
}

function createView(): WebContentsView | null {
  const window = getMainWindow()
  if (!window || window.isDestroyed()) {
    return null
  }
  const panel = getPanel()
  const url = panelUrl(panel)
  if (!url) {
    return null
  }
  const state = pc()
  const profileId = resolveProfileId(panel.profileId ?? undefined)
  const profileSession = getSession(profileId)
  const created = new WebContentsView({
    webPreferences: {
      session: profileSession,
      additionalArguments: profileIdentityArguments(),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false
    }
  })
  state.view = created
  state.viewProfileId = profileId
  attachView(created, window)
  created.setVisible(false)
  created.webContents.setWindowOpenHandler((details) => {
    void ctxRef?.commands.execute('tabs.create', { url: details.url }, { source: 'side-panel' })
    return { action: 'deny' }
  })
  const load = (): void => {
    if (state.view !== created || created.webContents.isDestroyed()) {
      return
    }
    void created.webContents.loadURL(panelUrl(state.handle?.get() ?? panel)).catch(() => {
      return undefined
    })
  }
  if (isIdentityReady(profileId)) {
    load()
  } else {
    void ensureIdentityReady(profileId).then(load)
  }
  applyResizerLayout()
  return created
}

function ensureView(): WebContentsView | null {
  const panel = getPanel()
  if (!panelUrl(panel)) {
    return null
  }
  const desiredProfile = resolveProfileId(panel.profileId ?? undefined)
  const state = pc()
  if (state.view && (state.viewProfileId !== desiredProfile || state.view.webContents.isDestroyed())) {
    destroyView()
  }
  if (!state.view) {
    return createView()
  }
  return state.view
}

function applyLayout(): void {
  const state = pc()
  const view = state.view
  const layout = ctxRef?.layout.compute()
  if (!layout || !view) {
    return
  }
  const visible = Boolean(panelUrl()) && !isHtmlFullScreen() && layout.panelView !== null && state.dockedTabId === null
  if (visible && layout.panelView) {
    const owner = getMainWindow()
    if (owner) {
      attachView(view, owner)
    }
    view.setBounds(layout.panelView)
    try {
      view.setBorderRadius(layout.contentRadius)
    } catch {
      // border radius is visual only
    }
    view.setVisible(true)
    return
  }
  if (getViewWindow(view)?.id === getCurrentWindowId()) {
    view.setVisible(false)
  }
}

function reloadClearedViews(profileId: string, site: string | null): void {
  for (const state of states.values()) {
    const view = state.view
    if (!view || state.viewProfileId !== profileId || view.webContents.isDestroyed()) {
      continue
    }
    if (site === null || registrableSite(view.webContents.getURL()) === site) {
      view.webContents.reloadIgnoringCache()
    }
  }
}

function setOpen(open: boolean, options?: { skipView?: boolean }): void {
  if (!open) {
    endResize()
  }
  pc().handle?.update((draft) => {
    draft.open = open
  })
  ctxRef?.layout.refresh({ animate: true })
  if (open && options?.skipView !== true && pc().dockedTabId === null) {
    ensureView()
  }
  applyLayout()
  ctxRef?.ui.notify()
}

function toggle(): boolean {
  setOpen(!getPanel().open)
  return true
}

function attachPanelWindow(windowId: number, slot: string, isPrimary: boolean, restored: boolean, fromWindowId: number | null): void {
  if (isPrimary) {
    pc().handle = primaryPanelHandle
    return
  }
  let initial: PanelState | null = null
  if (restored) {
    const saved = getSavedWindow(slot)?.panel
    if (saved) {
      const parsed = panelSchema.safeParse(saved)
      if (parsed.success) {
        initial = parsed.data
      }
    }
  }
  if (!initial) {
    const source = (fromWindowId !== null ? states.get(fromWindowId)?.handle?.get() : undefined) ?? primaryPanelHandle?.get()
    initial = structuredClone(source ?? { url: '', profileId: null, width: 400, open: false })
  }
  const data = initial
  const handle = {
    get: () => data,
    update: (mutate: (draft: PanelState) => void) => {
      mutate(data)
      saveWindowRecord(slot, { panel: structuredClone(data) })
      ctxRef?.ui.notify()
    }
  }
  pc().handle = handle
}

let primaryPanelHandle: { get(): PanelState; update(mutate: (draft: PanelState) => void): void } | null = null

export function registerSidePanel(ctx: FeatureContext): void {
  ctxRef = ctx
  setupResizer(ctx)
  const sliceHandle = ctx.store.register<PanelState>('panel', {
    version: 1,
    schema: panelSchema,
    createDefault: () => ({ url: '', profileId: null, width: 400, open: false })
  })
  primaryPanelHandle = sliceHandle

  ctx.layout.registerRegion('right', () => {
    const panel = getPanel()
    if (!panel.open || !panelUrl(panel)) {
      return 0
    }
    return clampWidth(panel.width)
  })
  ctx.events.on('window.created', (payload) => {
    const data = payload as { windowId: number; slot: string; isPrimary: boolean; fromWindowId?: number | null; restored?: boolean }
    withWindow(data.windowId, () => {
      attachPanelWindow(data.windowId, data.slot, data.isPrimary, data.restored === true, data.fromWindowId ?? null)
      ctx.layout.refresh()
    })
  })
  ctx.layout.onChange(() => {
    applyLayout()
    applyResizerLayout()
  })
  ctx.events.on('tab.docked', (payload) => {
    const data = payload as { tabId: string }
    pc().dockedTabId = data.tabId
    applyLayout()
    applyResizerLayout()
  })
  ctx.events.on('tab.undocked', () => {
    pc().dockedTabId = null
    if (getPanel().open) {
      ensureView()
    }
    applyLayout()
    applyResizerLayout()
  })
  ctx.events.on('tab.view-created', () => {
    setImmediate(() => {
      if (getPanel().open) {
        applyResizerLayout()
      }
    })
  })
  ctx.events.on('popup.tab-created', () => {
    if (getPanel().open) {
      applyResizerLayout()
    }
  })
  ctx.events.on('active-tab-changed', () => {
    if (getPanel().open) {
      applyResizerLayout()
    }
  })
  ctx.view.register(() => ({
    panel: getPanel(),
    panelAnimating: ctx.layout.compute().rightAnimating
  }))

  ctx.events.on('window.closed', (payload) => {
    const windowId = (payload as { windowId: number }).windowId
    withWindow(windowId, () => {
      destroyView()
      states.delete(windowId)
    })
  })
  ctx.events.on('settings.updated', (payload) => {
    const data = payload as { searchEngine?: string; customSearchUrl?: string }
    if (data.searchEngine === undefined && data.customSearchUrl === undefined) {
      return
    }
    if (getPanel().url) {
      return
    }
    const currentView = pc().view
    if (currentView && !currentView.webContents.isDestroyed()) {
      void currentView.webContents.loadURL(defaultPanelUrl()).catch(() => {
        return undefined
      })
    }
  })

  ctx.events.on('browsing-data.cleared', (payload) => {
    const data = payload as { profileId: string; site: string | null }
    reloadClearedViews(data.profileId, data.site)
  })
  ctx.events.on('profile.usage', (payload) => {
    const data = payload as { profileId: string; uses: string[] }
    if (getPanel().profileId === data.profileId) {
      data.uses.push('side panel')
    }
  })
  ctx.events.on('profile.deleted', (payload) => {
    const data = payload as { profileId: string }
    if (getPanel().profileId === data.profileId) {
      destroyView()
      pc().handle?.update((draft) => {
        draft.profileId = null
      })
      ctx.layout.refresh()
    }
  })

  ctx.commands.register({
    id: 'sidePanel.toggle',
    title: 'Show or hide side panel',
    category: 'Side panel',
    defaultKeys: 'Shift+Cmd+E',
    scope: 'browser',
    schema: z.undefined(),
    run: () => toggle()
  })
  ctx.commands.register({
    id: 'sidePanel.open',
    title: 'Open side panel',
    category: 'Side panel',
    scope: 'any',
    schema: z.object({ skipView: z.boolean().optional() }).optional(),
    run: (args) => {
      setOpen(true, { skipView: args?.skipView === true })
      return true
    }
  })
  ctx.commands.register({
    id: 'sidePanel.close',
    title: 'Close side panel',
    category: 'Side panel',
    scope: 'any',
    schema: z.undefined(),
    run: () => {
      setOpen(false)
      return true
    }
  })
  ctx.commands.register({
    id: 'sidePanel.home',
    title: 'Go to side panel home',
    category: 'Side panel',
    scope: 'any',
    schema: z.undefined(),
    run: async () => {
      if (dockedTabId() !== null) {
        await ctx.commands.execute('tabs.returnFromPanel', undefined, { source: 'side-panel' })
        return true
      }
      const url = panelUrl()
      if (!url) {
        return false
      }
      const target = ensureView()
      if (!target) {
        return false
      }
      void target.webContents.loadURL(url).catch(() => {
        return undefined
      })
      return true
    }
  })
  ctx.commands.register({
    id: 'sidePanel.back',
    title: 'Go back in side panel',
    category: 'Side panel',
    scope: 'any',
    schema: z.undefined(),
    run: async () => {
      if (dockedTabId() !== null) {
        await ctx.commands.execute('tabs.back', { tabId: dockedTabId() }, { source: 'side-panel' })
        return true
      }
      const view = pc().view
      if (!view || view.webContents.isDestroyed()) {
        return false
      }
      if (!view.webContents.navigationHistory.canGoBack()) {
        return false
      }
      view.webContents.navigationHistory.goBack()
      return true
    }
  })
  ctx.commands.register({
    id: 'sidePanel.reload',
    title: 'Reload side panel',
    category: 'Side panel',
    scope: 'any',
    schema: z.undefined(),
    run: async () => {
      if (dockedTabId() !== null) {
        await ctx.commands.execute('tabs.reload', { tabId: dockedTabId() }, { source: 'side-panel' })
        return true
      }
      const view = pc().view
      if (!view || view.webContents.isDestroyed()) {
        return false
      }
      view.webContents.reload()
      return true
    }
  })
  ctx.commands.register({
    id: 'sidePanel.setWidth',
    title: 'Set side panel width',
    category: 'Side panel',
    schema: z.object({ width: z.number() }),
    run: (args) => {
      pc().handle?.update((draft) => {
        draft.width = clampWidth(args.width)
      })
      ctx.layout.refresh()
      applyLayout()
      ctx.ui.notify()
      return true
    }
  })
  ctx.commands.register({
    id: 'sidePanel.resizeStart',
    title: 'Start resizing side panel',
    category: 'Side panel',
    schema: z.object({}),
    run: () => startResize()
  })
  ctx.commands.register({
    id: 'sidePanel.resizeEnd',
    title: 'Stop resizing side panel',
    category: 'Side panel',
    schema: z.object({}),
    run: () => endResize()
  })
  ctx.commands.register({
    id: 'sidePanel.setConfig',
    title: 'Configure side panel',
    category: 'Side panel',
    scope: 'any',
    schema: z.object({ url: z.string(), profileId: z.string().nullable() }),
    run: (args) => {
      const previousOpen = getPanel().open
      const previousUrl = getPanel().url
      const previousProfile = getPanel().profileId
      const nextUrl = args.url.trim()
      if (args.profileId && !getProfile(args.profileId)) {
        throw new Error(t('Profile not found'))
      }
      if (nextUrl && !/^https?:\/\//i.test(nextUrl)) {
        throw new Error(t('The URL must start with http:// or https://'))
      }
      pc().handle?.update((draft) => {
        draft.url = nextUrl
        draft.profileId = args.profileId
        if (!draft.url) {
          draft.open = false
        }
      })
      if (previousProfile !== args.profileId) {
        destroyView()
      }
      const currentView = pc().view
      if (previousUrl !== nextUrl && currentView) {
        void currentView.webContents.loadURL(nextUrl || defaultPanelUrl()).catch(() => {
          return undefined
        })
      }
      if (getPanel().open) {
        ensureView()
      }
      const closing = previousOpen && !getPanel().open
      ctx.layout.refresh({ animate: closing })
      applyLayout()
      ctx.ui.notify()
      return true
    }
  })
}
