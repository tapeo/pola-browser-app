import { t } from '@/shared/main/i18n'
import { app, BrowserWindow, Menu, WebContentsView, ipcMain, webContents } from 'electron'
import { z } from 'zod'
import { MAX_NEW_TAB_PANEL_HEIGHT, NEW_TAB_PANEL_HEIGHT } from '@/shared/common/constants'
import { isPrivateProfileId, PRIVATE_PROFILE_ID, profileLabel } from '@/shared/common/profiles'
import type { FeatureContext } from '@/shared/main/feature'
import { getTabManager, withOwnerTab } from '@/features/tabs/main'
import { getProfile, getProfiles } from '@/features/profiles/main'
import {
  attachView,
  barePreloadPath,
  detachView,
  focusMainContent,
  getCurrentWindowId,
  getLastFocusedWindow,
  getMainWindow,
  getWindowById,
  isMainContent,
  loadRendererContents,
  registerRendererContents,
  withWindow
} from '@/features/shell/main'
import { registerCopyUrl } from './copyUrl'
import { newTabPanelBounds, newTabRegion } from './panelBounds'
import { SWIPE_CHANNEL } from '../shared/swipe'
import type { SwipeDirection } from '../shared/swipe'

const SWIPE_COOLDOWN_MS = 500
const lastSwipeByWebContents = new Map<number, { at: number; direction: SwipeDirection }>()

let ctxRef: FeatureContext | null = null
let newTabOpen = false
let newTabMode: 'new' | 'edit' | 'pinned' = 'new'
let newTabUrl = ''
let newTabPrivate = false
let newTabPinnedTabId: string | null = null
let newTabRequestId = 0
let newTabCardHeight = NEW_TAB_PANEL_HEIGHT
let newTabView: WebContentsView | null = null
let unregisterNewTabContents: (() => void) | null = null
let profileMenuOpen = false
let newTabWindowId: number | null = null

function newTabOwnerWindow(): Electron.BrowserWindow | null {
  if (newTabWindowId !== null) {
    const owner = getWindowById(newTabWindowId)
    if (owner) {
      return owner
    }
  }
  return getMainWindow()
}

// The panel is one view shared by all windows: "open" only counts in the window that shows it.
function isNewTabOpenHere(): boolean {
  return newTabOpen && newTabWindowId === getCurrentWindowId()
}

function focusNewTabInput(view: WebContentsView): void {
  if (view.webContents.isDestroyed()) {
    return
  }
  view.webContents.focus()
  ctxRef?.ui.push({ type: 'new-tab-focus' })
}

function ensureNewTabView(): WebContentsView | null {
  if (newTabView && !newTabView.webContents.isDestroyed()) {
    return newTabView
  }
  const window = newTabOwnerWindow()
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
  created.webContents.on('did-finish-load', () => {
    if (newTabOpen && newTabView === created) {
      focusNewTabInput(created)
    }
  })
  unregisterNewTabContents = registerRendererContents(created.webContents, window.id)
  newTabView = created
  if (newTabWindowId === null) {
    newTabWindowId = window.id
  }
  loadRendererContents(created.webContents, 'newtab')
  return created
}

function applyNewTabLayout(): void {
  if (!newTabView || newTabView.webContents.isDestroyed()) {
    return
  }
  const window = newTabOwnerWindow()
  if (!window || window.isDestroyed()) {
    return
  }
  const view = newTabView
  const current = ctxRef
  if (!newTabOpen || !current) {
    view.setVisible(false)
    return
  }
  withWindow(window, () => {
    const layout = current.layout.compute()
    if (layout.htmlFullScreen) {
      view.setVisible(false)
      return
    }
    const region = newTabRegion(layout, current.layout.getSidebarPosition())
    attachView(view, window)
    view.setBounds(newTabPanelBounds(layout.tab, region, layout.windowWidth, newTabCardHeight))
    view.setVisible(true)
  })
}

function onLayoutChange(): void {
  if (newTabWindowId === getCurrentWindowId()) {
    applyNewTabLayout()
  }
}

function tabIsLoading(contents: Electron.WebContents): boolean {
  return withOwnerTab(contents.id, (manager, tabId) => manager.getRuntime(tabId).loading) ?? false
}

function focusActiveContent(): void {
  const active = getTabManager().getActiveWebContents()
  if (active && !active.isDestroyed()) {
    active.focus()
    return
  }
  focusMainContent()
}

function openNewTabPanel(
  mode: 'new' | 'edit' | 'pinned' = 'new',
  privateMode = false,
  pinnedTabId: string | null = null,
  focusInput = true
): void {
  const currentWindow = getMainWindow()
  if (!currentWindow || currentWindow.isDestroyed()) {
    return
  }
  if (newTabWindowId !== currentWindow.id) {
    newTabWindowId = currentWindow.id
    newTabOpen = false
  }
  const view = ensureNewTabView()
  if (!view) {
    return
  }
  const manager = getTabManager()
  const activeTabId = manager.getActiveTabId()
  let nextMode: 'new' | 'edit' | 'pinned' = 'new'
  let nextUrl = ''
  let nextPrivate = false
  let nextPinnedTabId: string | null = null
  if (mode === 'edit' && activeTabId) {
    nextMode = 'edit'
    nextUrl = manager.getRecord(activeTabId)?.url ?? ''
  } else if (mode === 'pinned' && pinnedTabId) {
    const record = manager.getRecord(pinnedTabId)
    if (!record) {
      return
    }
    nextMode = 'pinned'
    nextUrl = record.pinnedUrl
    nextPinnedTabId = pinnedTabId
  } else if (mode === 'new') {
    nextPrivate = privateMode
  }
  const changed =
    !newTabOpen ||
    newTabMode !== nextMode ||
    newTabUrl !== nextUrl ||
    newTabPrivate !== nextPrivate ||
    newTabPinnedTabId !== nextPinnedTabId ||
    mode !== 'new'
  if (changed) {
    if (!newTabOpen) {
      newTabCardHeight = NEW_TAB_PANEL_HEIGHT
    }
    newTabMode = nextMode
    newTabUrl = nextUrl
    newTabPrivate = nextPrivate
    newTabPinnedTabId = nextPinnedTabId
    newTabRequestId += 1
    newTabOpen = true
    applyNewTabLayout()
    ctxRef?.ui.notify()
  }
  if (focusInput && !view.webContents.isLoading()) {
    focusNewTabInput(view)
  }
}

function handleSwipe(webContentsId: number, rawDirection: unknown): void {
  if (rawDirection !== 'back' && rawDirection !== 'forward') {
    return
  }
  withOwnerTab(webContentsId, (manager, tabId) => {
    const now = Date.now()
    const previous = lastSwipeByWebContents.get(webContentsId)
    if (previous && previous.direction === rawDirection && now - previous.at < SWIPE_COOLDOWN_MS) {
      return
    }
    const navigated = rawDirection === 'back' ? manager.goBack(tabId) : manager.goForward(tabId)
    if (navigated) {
      lastSwipeByWebContents.set(webContentsId, { at: now, direction: rawDirection })
    }
  })
}

function closeNewTabPanel(returnFocus = true): void {
  if (!newTabOpen) {
    return
  }
  newTabOpen = false
  newTabMode = 'new'
  newTabUrl = ''
  newTabPrivate = false
  newTabPinnedTabId = null
  newTabCardHeight = NEW_TAB_PANEL_HEIGHT
  applyNewTabLayout()
  ctxRef?.ui.notify()
  if (returnFocus) {
    focusActiveContent()
  }
}

export function registerNavigation(ctx: FeatureContext): void {
  ctxRef = ctx
  ctx.view.register(() => {
    return {
      newTab: {
        open: isNewTabOpenHere(),
        mode: newTabMode,
        url: newTabUrl,
        requestId: newTabRequestId,
        private: newTabPrivate,
        tabId: newTabPinnedTabId
      }
    }
  })

  registerCopyUrl(ctx)

  ipcMain.on(SWIPE_CHANNEL, (event, rawDirection: unknown) => {
    handleSwipe(event.sender.id, rawDirection)
  })
  ctx.events.on('tab.view-destroyed', (payload) => {
    const data = payload as { webContentsId: number }
    lastSwipeByWebContents.delete(data.webContentsId)
  })

  app.on('web-contents-created', (_event, contents) => {
    contents.on('focus', () => {
      if (!newTabOpen || profileMenuOpen) {
        return
      }
      if (newTabView && contents === newTabView.webContents) {
        return
      }
      if (isMainContent(contents)) {
        return
      }
      if (tabIsLoading(contents)) {
        return
      }
      closeNewTabPanel(false)
    })
  })

  ctx.commands.register({
    id: 'tabs.new',
    title: 'New tab',
    category: 'Tabs',
    defaultKeys: 'Cmd+T',
    scope: 'browser',
    schema: z.undefined(),
    run: () => {
      if (isNewTabOpenHere()) {
        closeNewTabPanel()
        return true
      }
      openNewTabPanel('new')
      return true
    }
  })
  ctx.commands.register({
    id: 'private.newTab',
    title: 'New private tab',
    category: 'Private',
    defaultKeys: 'Shift+Cmd+N',
    scope: 'browser',
    schema: z.undefined(),
    run: () => {
      if (isNewTabOpenHere() && newTabMode === 'new') {
        newTabPrivate = !newTabPrivate
        ctxRef?.ui.notify()
        if (newTabView) {
          focusNewTabInput(newTabView)
        }
        return true
      }
      openNewTabPanel('new', true)
      return true
    }
  })
  ctx.commands.register({
    id: 'private.openUrl',
    title: 'Open URL in a private tab',
    category: 'Private',
    scope: 'any',
    schema: z.object({ url: z.string() }),
    run: async (args) => {
      const result = await ctx.commands.execute(
        'tabs.create',
        { url: args.url, profileId: PRIVATE_PROFILE_ID, background: false },
        { source: 'ui' }
      )
      return result.ok ? result.result : null
    }
  })
  ctx.commands.register({
    id: 'navigation.setNewTabPrivate',
    title: 'Open new tab in private mode',
    category: 'Navigation',
    scope: 'any',
    schema: z.object({ private: z.boolean() }),
    run: (args) => {
      if (!newTabOpen || newTabMode !== 'new') {
        return false
      }
      if (newTabPrivate === args.private) {
        return true
      }
      newTabPrivate = args.private
      ctxRef?.ui.notify()
      if (newTabView) {
        focusNewTabInput(newTabView)
      }
      return true
    }
  })
  ctx.commands.register({
    id: 'navigation.focusUrl',
    title: 'Edit address',
    category: 'Navigation',
    defaultKeys: 'Cmd+L',
    scope: 'browser',
    schema: z.undefined(),
    run: () => {
      openNewTabPanel('edit')
      return true
    }
  })
  ctx.commands.register({
    id: 'navigation.editPinnedUrl',
    title: 'Edit pinned URL',
    category: 'Navigation',
    scope: 'any',
    schema: z.object({ tabId: z.string() }),
    run: (args) => {
      openNewTabPanel('pinned', false, args.tabId)
      return true
    }
  })
  ctx.commands.register({
    id: 'navigation.closeNewTab',
    title: 'Close new tab',
    category: 'Navigation',
    scope: 'browser',
    schema: z.object({}),
    run: () => {
      closeNewTabPanel()
      return true
    }
  })
  ctx.commands.register({
    id: 'navigation.setNewTabHeight',
    title: 'Resize new tab panel',
    category: 'Navigation',
    scope: 'any',
    schema: z.object({
      height: z.number().int().min(NEW_TAB_PANEL_HEIGHT).max(MAX_NEW_TAB_PANEL_HEIGHT)
    }),
    run: (args) => {
      if (args.height === newTabCardHeight) {
        return true
      }
      newTabCardHeight = args.height
      applyNewTabLayout()
      return true
    }
  })
  ctx.commands.register({
    id: 'navigation.navigate',
    title: 'Navigate',
    category: 'Navigation',
    scope: 'browser',
    schema: z.object({
      url: z.string(),
      rawInput: z.string().optional(),
      inputKind: z.enum(['url', 'search', 'suggestion']).optional()
    }),
    run: (args) => {
      const manager = getTabManager()
      const activeTabId = manager.getActiveTabId()
      if (!activeTabId) {
        return false
      }
      const submit = (tabId: string): void => {
        const profileId = manager.getRecord(tabId)?.profileId
        if (args.rawInput && profileId) {
          ctx.events.emit('navigation.submitted', {
            profileId,
            tabId,
            url: args.url,
            rawInput: args.rawInput,
            inputKind: args.inputKind ?? 'url',
            isPrivate: isPrivateProfileId(profileId)
          })
        }
        closeNewTabPanel()
        const wc = manager.getWebContents(tabId)
        if (wc && !wc.isDestroyed()) {
          wc.focus()
        }
      }
      manager.releaseSiteHold(activeTabId)
      if (manager.routeFor(activeTabId, args.url)) {
        return ctx.commands.execute('tabs.create', { url: args.url }, { source: 'ui' }).then((result) => {
          if (result.ok && typeof result.result === 'string') {
            submit(result.result)
          }
          return result.ok
        })
      }
      manager.openUrl(activeTabId, args.url)
      submit(activeTabId)
      return true
    }
  })
  ctx.commands.register({
    id: 'navigation.profileMenu',
    title: 'Choose profile',
    category: 'Navigation',
    scope: 'any',
    schema: z.object({
      mode: z.enum(['new', 'edit']),
      profileId: z.string(),
      tabId: z.string().nullable().optional()
    }),
    run: (args) => {
      const window = BrowserWindow.getFocusedWindow() ?? getMainWindow()
      let chosen = false
      const items: Electron.MenuItemConstructorOptions[] = getProfiles().map((profile) => ({
        label: profileLabel(profile),
        type: 'radio' as const,
        checked: profile.id === args.profileId,
        click: () => {
          chosen = true
          if (args.mode === 'edit' && args.tabId) {
            void ctx.commands.execute('tabs.openInProfile', { tabId: args.tabId, profileId: profile.id }, { source: 'menu' })
            return
          }
          ctx.ui.push({ type: 'new-tab-profile', profileId: profile.id })
        }
      }))
      const template: Electron.MenuItemConstructorOptions[] =
        args.mode === 'edit'
          ? [{ label: t('Reopen this tab in…'), enabled: false }, { type: 'separator' }, ...items]
          : items
      const menu = Menu.buildFromTemplate(template)
      const popupOptions: Electron.PopupOptions = {
        callback: () => {
          profileMenuOpen = false
          ctx.ui.push({ type: 'profile-menu-closed' })
          if (args.mode !== 'new' || !newTabOpen) {
            return
          }
          if (chosen) {
            if (newTabView) {
              focusNewTabInput(newTabView)
            }
            return
          }
          const focused = webContents.getFocusedWebContents()
          if (focused && newTabView && focused !== newTabView.webContents) {
            closeNewTabPanel(false)
          }
        }
      }
      if (window) {
        popupOptions.window = window
      }
      profileMenuOpen = true
      menu.popup(popupOptions)
      return true
    }
  })
  ctx.commands.register({
    id: 'navigation.openInSpace',
    title: 'Open URL in space',
    category: 'Navigation',
    schema: z.object({
      url: z.string(),
      profileId: z.string().nullable().optional(),
      background: z.boolean().optional(),
      keepProfile: z.boolean().optional(),
      rawInput: z.string().optional(),
      inputKind: z.enum(['url', 'search', 'suggestion']).optional()
    }),
    run: async (args) => {
      let profileId = args.profileId ?? null
      if (profileId && !getProfile(profileId)) {
        profileId = null
      }
      if (isPrivateProfileId(profileId)) {
        profileId = PRIVATE_PROFILE_ID
      }
      const result = await ctx.commands.execute(
        'tabs.create',
        { url: args.url, profileId, background: args.background ?? false, keepProfile: args.keepProfile },
        { source: 'ui' }
      )
      if (args.rawInput) {
        let tabId: string | undefined
        if (result.ok && typeof result.result === 'string') {
          tabId = result.result
          profileId = getTabManager().getRecord(tabId)?.profileId ?? profileId
        }
        ctx.events.emit('navigation.submitted', {
          profileId,
          tabId,
          url: args.url,
          rawInput: args.rawInput,
          inputKind: args.inputKind ?? 'url',
          isPrivate: isPrivateProfileId(profileId)
        })
      }
      return result.ok ? result.result : null
    }
  })
}

function revealStartSurface(): void {
  const activeTabId = getTabManager().getActiveTabId()
  if (!activeTabId) {
    openNewTabPanel('new')
    return
  }
  focusActiveContent()
}

export function showStartSurface(): void {
  const window = getMainWindow()
  if (!window || window.isDestroyed()) {
    return
  }
  if (window.isFocused()) {
    revealStartSurface()
    return
  }
  let done = false
  let timer: ReturnType<typeof setTimeout> | null = null
  const finish = (): void => {
    if (done) {
      return
    }
    done = true
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
    window.off('focus', finish)
    if (window.isDestroyed()) {
      return
    }
    revealStartSurface()
  }
  timer = setTimeout(finish, 300)
  window.once('focus', finish)
}

let newTabWarmupTimer: ReturnType<typeof setTimeout> | null = null

export function startNavigation(ctx: FeatureContext): void {
  ctxRef = ctx
  if (newTabWarmupTimer) {
    clearTimeout(newTabWarmupTimer)
  }
  newTabWarmupTimer = setTimeout(() => {
    newTabWarmupTimer = null
    ensureNewTabView()
  }, 1500)
  ctx.layout.onChange(() => {
    onLayoutChange()
    queueMicrotask(onLayoutChange)
  })
  ctx.events.on('tab.dropped', () => {
    if (newTabOpen) {
      closeNewTabPanel(false)
    }
  })
  ctx.events.on('window.before-close', (payload) => {
    const data = payload as { windowId: number }
    if (newTabWindowId !== data.windowId) {
      return
    }
    newTabOpen = false
    newTabWindowId = null
    if (newTabView && !newTabView.webContents.isDestroyed()) {
      // Detached so it outlives the window; the next open attaches it where it is needed.
      newTabView.setVisible(false)
      detachView(newTabView)
    }
  })
  ctx.events.on('active-tab-changed', (payload) => {
    const data = payload as { tabId: string | null; windowId?: number }
    if (data.tabId === null) {
      const eventWindowId = data.windowId ?? getCurrentWindowId()
      const focusedId = getLastFocusedWindow()?.id ?? null
      const panelOpenElsewhere = newTabOpen && newTabWindowId !== null && newTabWindowId !== eventWindowId
      if (panelOpenElsewhere && focusedId !== eventWindowId) {
        return
      }
      withWindow(eventWindowId, () => openNewTabPanel('new', false, null, focusedId === eventWindowId))
      return
    }
    if (isNewTabOpenHere()) {
      closeNewTabPanel(false)
    }
  })
  app.on('before-quit', () => {
    if (newTabWarmupTimer) {
      clearTimeout(newTabWarmupTimer)
      newTabWarmupTimer = null
    }
    unregisterNewTabContents?.()
    unregisterNewTabContents = null
  })
}
