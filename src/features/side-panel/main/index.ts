import { t } from '@/shared/main/i18n'
import { WebContentsView } from 'electron'
import { z } from 'zod'
import { PANEL_MAX_WIDTH, PANEL_MIN_WIDTH } from '@/shared/common/constants'
import type { PanelState } from '@/shared/common/types'
import type { FeatureContext } from '@/shared/main/feature'
import { getMainWindow, getSettings, isHtmlFullScreen } from '@/features/shell/main'
import { searchHomeUrl } from '@/shared/common/url'
import { getProfile, getSession, profileIdentityArguments, resolveProfileId } from '@/features/profiles/main'
import { applyResizerLayout, endResize, setupResizer, startResize } from './resizer'

const panelSchema = z.object({
  url: z.string(),
  profileId: z.string().nullable(),
  width: z.number(),
  open: z.boolean()
})

let ctxRef: FeatureContext | null = null
let handle: { get(): PanelState; update(mutate: (draft: PanelState) => void): void } | null = null
let view: WebContentsView | null = null
let viewProfileId: string | null = null
let dockedTabId: string | null = null

function getPanel(): PanelState {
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
  if (!view) {
    return
  }
  const window = getMainWindow()
  if (window && !window.isDestroyed()) {
    try {
      window.contentView.removeChildView(view)
    } catch {
      view = null
      viewProfileId = null
      return
    }
  }
  try {
    if (!view.webContents.isDestroyed()) {
      view.webContents.close()
    }
  } catch {
    view = null
    viewProfileId = null
    return
  }
  view = null
  viewProfileId = null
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
  view = created
  viewProfileId = profileId
  window.contentView.addChildView(created)
  created.setVisible(false)
  created.webContents.setWindowOpenHandler((details) => {
    void ctxRef?.commands.execute('tabs.create', { url: details.url }, { source: 'side-panel' })
    return { action: 'deny' }
  })
  void created.webContents.loadURL(url).catch(() => {
    return undefined
  })
  applyResizerLayout()
  return created
}

function ensureView(): WebContentsView | null {
  const panel = getPanel()
  if (!panelUrl(panel)) {
    return null
  }
  const desiredProfile = resolveProfileId(panel.profileId ?? undefined)
  if (view && viewProfileId !== desiredProfile) {
    destroyView()
  }
  if (!view) {
    return createView()
  }
  return view
}

function applyLayout(): void {
  const layout = ctxRef?.layout.compute()
  if (!layout || !view) {
    return
  }
  const visible = Boolean(panelUrl()) && !isHtmlFullScreen() && layout.panelView !== null && dockedTabId === null
  if (visible && layout.panelView) {
    view.setBounds(layout.panelView)
    view.setVisible(true)
    return
  }
  view.setVisible(false)
}

function setOpen(open: boolean, options?: { skipView?: boolean }): void {
  if (!open) {
    endResize()
  }
  handle?.update((draft) => {
    draft.open = open
  })
  ctxRef?.layout.refresh({ animate: true })
  if (open && options?.skipView !== true && dockedTabId === null) {
    ensureView()
  }
  applyLayout()
  ctxRef?.ui.notify()
}

function toggle(): boolean {
  setOpen(!getPanel().open)
  return true
}

export function registerSidePanel(ctx: FeatureContext): void {
  ctxRef = ctx
  setupResizer(ctx)
  const sliceHandle = ctx.store.register<PanelState>('panel', {
    version: 1,
    schema: panelSchema,
    createDefault: () => ({ url: '', profileId: null, width: 400, open: false })
  })
  handle = sliceHandle

  ctx.layout.registerRegion('right', () => {
    const panel = getPanel()
    if (!panel.open || !panelUrl(panel)) {
      return 0
    }
    return clampWidth(panel.width)
  })
  ctx.layout.onChange(() => {
    applyLayout()
    applyResizerLayout()
  })
  ctx.events.on('tab.docked', (payload) => {
    const data = payload as { tabId: string }
    dockedTabId = data.tabId
    applyLayout()
    applyResizerLayout()
  })
  ctx.events.on('tab.undocked', () => {
    dockedTabId = null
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
  ctx.view.register(() => ({ panel: getPanel(), panelAnimating: ctx.layout.compute().rightAnimating }))

  ctx.events.on('settings.updated', (payload) => {
    const data = payload as { searchEngine?: string; customSearchUrl?: string }
    if (data.searchEngine === undefined && data.customSearchUrl === undefined) {
      return
    }
    if (getPanel().url) {
      return
    }
    if (view && !view.webContents.isDestroyed()) {
      void view.webContents.loadURL(defaultPanelUrl()).catch(() => {
        return undefined
      })
    }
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
      handle?.update((draft) => {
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
      if (dockedTabId !== null) {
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
      if (dockedTabId !== null) {
        await ctx.commands.execute('tabs.back', { tabId: dockedTabId }, { source: 'side-panel' })
        return true
      }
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
      if (dockedTabId !== null) {
        await ctx.commands.execute('tabs.reload', { tabId: dockedTabId }, { source: 'side-panel' })
        return true
      }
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
      handle?.update((draft) => {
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
      handle?.update((draft) => {
        draft.url = nextUrl
        draft.profileId = args.profileId
        if (!draft.url) {
          draft.open = false
        }
      })
      if (previousProfile !== args.profileId) {
        destroyView()
      }
      if (previousUrl !== nextUrl && view) {
        void view.webContents.loadURL(nextUrl || defaultPanelUrl()).catch(() => {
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
