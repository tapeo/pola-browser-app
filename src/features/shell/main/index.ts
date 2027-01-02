import { AsyncLocalStorage } from 'node:async_hooks'
import { BrowserWindow, app, dialog, nativeTheme, shell, systemPreferences } from 'electron'
import { z } from 'zod'
import { CONTENT_GUTTER, SIDEBAR_MAX_WIDTH, SIDEBAR_MIN_WIDTH, SIDEBAR_TRAFFIC_LIGHTS_MIN_WIDTH, TOP_TABS_CHROME_HEIGHT } from '@/shared/common/constants'
import { languageSettingSchema, downloadPromptSchema, migrateSettingsSlice, settingsSchema, tabLayoutSchema } from '@/shared/common/settings'
import { resolveLocale } from '@/shared/common/i18n'
import { contentFrame } from '@/shared/common/contentFrame'
import { setMainLocale, t } from '@/shared/main/i18n'
import type { Settings, TabLayout, WindowMaterial } from '@/shared/common/types'
import { createDefaultWindowState, windowStateSchema, type WindowState } from '@/shared/common/window-state'
import { mainOutPath } from '@/shared/main/app-paths'
import { backgroundWindowOptions, isBackgroundWindows, presentWindow } from '@/shared/main/background-windows'
import { showMessage } from '@/shared/main/dialogs'
import type { FeatureContext } from '@/shared/main/feature'
import type { SliceHandle } from '@/shared/main/store'
import { registerSidebar } from './sidebar'
import { shellWindowDriver, type WindowThemeOverlay } from './platform'
import { isSidebarPeeking, onSidebarPeekSettingsChange, setupSidebarPeek } from './sidebarPeek'
import { claimLaunchGlow } from './launchGlow'
import {
  clearLastClosedWindow,
  getLastClosedWindow,
  getRestorableWindowSlots,
  getSavedWindow,
  removeWindowRecord,
  saveWindowRecord
} from '@/shared/main/windows-file'

let ctxRef: FeatureContext | null = null

interface ShellWindowEntry {
  slot: string
  htmlFullScreen: boolean
  contentBounds: Electron.Rectangle | null
  initialBounds: Electron.Rectangle | null
}

interface WindowContextStore {
  windowId: number
}

const windowContext = new AsyncLocalStorage<WindowContextStore>()
const windows = new Map<number, BrowserWindow>()
const windowTitles = new Map<number, string>()
const windowEntries = new Map<number, ShellWindowEntry>()
const windowIdBySlot = new Map<string, number>()
let primaryWindowId: number | null = null
let lastFocusedWindowId: number | null = null
let nextSecondaryIndex = 2
const rendererOwners = new Map<Electron.WebContents, number>()
let contentsWindowResolver: ((contents: Electron.WebContents) => BrowserWindow | null) | null = null
let settingsWindow: BrowserWindow | null = null
const auxiliaryWindows = new Set<BrowserWindow>()
const auxiliaryPages = new WeakMap<BrowserWindow, 'settings' | 'downloads' | 'welcome'>()
let settingsHandle: SliceHandle<Settings> | null = null
let windowStateHandle: SliceHandle<WindowState> | null = null
let quitting = false
let closingApp = false
let windowTheme: WindowThemeOverlay = { dark: false }

function entryFor(window: BrowserWindow): ShellWindowEntry {
  let entry = windowEntries.get(window.id)
  if (!entry) {
    entry = { slot: `w${window.id}`, htmlFullScreen: false, contentBounds: null, initialBounds: null }
    windowEntries.set(window.id, entry)
  }
  return entry
}

function liveWindows(): BrowserWindow[] {
  return [...windows.values()].filter((window) => !window.isDestroyed())
}

export function getPrimaryWindow(): BrowserWindow | null {
  if (primaryWindowId !== null) {
    const primary = getWindowById(primaryWindowId)
    if (primary) {
      return primary
    }
  }
  return liveWindows()[0] ?? null
}

export function getCurrentWindow(): BrowserWindow | null {
  const store = windowContext.getStore()
  if (store) {
    const window = getWindowById(store.windowId)
    if (window) {
      return window
    }
    return null
  }
  return getPrimaryWindow()
}

export function getMainWindow(): BrowserWindow | null {
  return getCurrentWindow()
}

export function getCurrentWindowId(): number {
  const store = windowContext.getStore()
  if (store) {
    return store.windowId
  }
  return primaryWindowId ?? getPrimaryWindow()?.id ?? 0
}

export function getCurrentWindowSlot(): string {
  const window = getCurrentWindow()
  if (!window) {
    return 'main'
  }
  return entryFor(window).slot
}

export function getWindowSlot(windowId: number): string | null {
  return windowEntries.get(windowId)?.slot ?? null
}

export function getWindows(): BrowserWindow[] {
  return liveWindows()
}

export function getWindowById(id: number): BrowserWindow | null {
  const window = windows.get(id)
  return window && !window.isDestroyed() ? window : null
}

export function getWindowBySlot(slot: string): BrowserWindow | null {
  const id = windowIdBySlot.get(slot)
  return id !== undefined ? getWindowById(id) : null
}

export function getLastFocusedWindow(): BrowserWindow | null {
  if (lastFocusedWindowId !== null) {
    const window = getWindowById(lastFocusedWindowId)
    if (window) {
      return window
    }
  }
  return getPrimaryWindow()
}

function setLastFocusedWindowId(windowId: number | null): void {
  if (lastFocusedWindowId === windowId) {
    return
  }
  lastFocusedWindowId = windowId
  ctxRef?.ui.notify()
}

export function activateWindow(window: BrowserWindow | null): void {
  if (!window || window.isDestroyed()) {
    return
  }
  setLastFocusedWindowId(window.id)
}

export function runWithWindowContext<T>(windowId: number, fn: () => T): T {
  return windowContext.run({ windowId }, fn)
}

export function bindWindowContext<T extends (...args: never[]) => unknown>(fn: T): T {
  const store = windowContext.getStore()
  if (!store) {
    return fn
  }
  return ((...args: Parameters<T>) => windowContext.run(store, () => fn(...args))) as T
}

export function withWindow<T>(target: BrowserWindow | number | null | undefined, fn: () => T): T {
  const resolved =
    typeof target === 'number' ? getWindowById(target) : target && !target.isDestroyed() ? target : null
  if (resolved) {
    return windowContext.run({ windowId: resolved.id }, fn)
  }
  return fn()
}

export function focusWindowById(id: number): boolean {
  const window = getWindowById(id)
  if (!window) {
    return false
  }
  if (window.isMinimized()) {
    window.restore()
  }
  window.show()
  window.focus()
  setLastFocusedWindowId(window.id)
  return true
}

const viewOwners = new WeakMap<Electron.View, BrowserWindow>()

export function getViewWindow(view: Electron.View): BrowserWindow | null {
  const owner = viewOwners.get(view)
  return owner && !owner.isDestroyed() ? owner : null
}

export function attachView(view: Electron.View, window: BrowserWindow | null = getCurrentWindow()): BrowserWindow | null {
  if (!window || window.isDestroyed()) {
    return null
  }
  const previous = viewOwners.get(view)
  if (previous && previous !== window && !previous.isDestroyed()) {
    try {
      previous.contentView.removeChildView(view)
    } catch {
      // ignore
    }
  }
  try {
    window.contentView.addChildView(view)
  } catch {
    // ignore
  }
  viewOwners.set(view, window)
  // Shared overlays move between windows: their page must follow, or it keeps the state and events of the old one.
  const contents = (view as Partial<Electron.WebContentsView>).webContents
  if (contents && rendererOwners.has(contents)) {
    rendererOwners.set(contents, window.id)
  }
  return window
}

export function detachView(view: Electron.View): void {
  const previous = viewOwners.get(view)
  if (previous && !previous.isDestroyed()) {
    try {
      previous.contentView.removeChildView(view)
    } catch {
      // ignore
    }
  }
  viewOwners.delete(view)
}

export function setWindowTitle(title: string | null, isPrivate = false): void {
  const window = getCurrentWindow()
  if (!window || window.isDestroyed()) {
    return
  }
  const value = !isPrivate && title ? title : ''
  windowTitles.set(window.id, value)
  window.setTitle(value || app.getName())
}

export function setContentsWindowResolver(resolver: (contents: Electron.WebContents) => BrowserWindow | null): void {
  contentsWindowResolver = resolver
}

export function windowForContents(contents: Electron.WebContents): BrowserWindow | null {
  const direct = BrowserWindow.fromWebContents(contents)
  if (direct && !direct.isDestroyed()) {
    return direct
  }
  const ownerId = rendererOwners.get(contents)
  if (ownerId !== undefined) {
    const owner = getWindowById(ownerId)
    if (owner) {
      return owner
    }
  }
  const resolved = contentsWindowResolver?.(contents) ?? null
  return resolved && !resolved.isDestroyed() ? resolved : null
}

export function runInContentsWindow<T>(contents: Electron.WebContents, fn: () => T): T {
  // Settings, Downloads and Welcome own no tabs: they act on the last focused browser window.
  const owner = windowForContents(contents)
  const window = (owner && getWindowById(owner.id)) ?? getLastFocusedWindow()
  return window ? withWindow(window, fn) : fn()
}

export function isMainWindowClosing(): boolean {
  return quitting || closingApp || liveWindows().length === 0
}

export function isAppQuitting(): boolean {
  return quitting || closingApp
}

export function getSettings(): ReturnType<typeof readSettings> {
  return readSettings()
}

export function isSharedWindowTabs(): boolean {
  return readSettings().sharedWindowTabs === true
}

function currentLocaleFromSettings(): ReturnType<typeof resolveLocale> {
  return resolveLocale(readSettings().language, [app.getLocale(), ...app.getPreferredSystemLanguages()])
}

export function applyLocaleFromSettings(): void {
  const locale = currentLocaleFromSettings()
  setMainLocale(locale)
  ctxRef?.events.emit('locale.updated', { locale })
}

function readSettings(): Settings {
  if (!ctxRef || !ctxRef.store.getEntry('settings')) {
    return {
      language: 'system',
      searchEngine: 'google',
      customSearchUrl: '',
      downloadDir: '',
      downloadPrompt: 'confirm',
      sidebarWidth: 268,
      sidebarVisible: true,
      suggestionsEnabled: true,
      statisticsEnabled: true,
      historyEnabled: true
    }
  }
  const data = ctxRef.store.getEntry('settings')?.data as Settings
  return data
}

function usesTopTabs(): boolean {
  return readSettings().tabLayout === 'top'
}

function updateWindowState(mutate: (state: WindowState) => void): void {
  if (!windowStateHandle) {
    return
  }
  windowStateHandle.update(mutate)
}

let boundsSaveTimer: ReturnType<typeof setTimeout> | null = null

function saveWindowBounds(window: BrowserWindow): void {
  if (boundsSaveTimer) {
    clearTimeout(boundsSaveTimer)
    boundsSaveTimer = null
  }
  if (window.isDestroyed()) {
    return
  }
  const bounds = window.getNormalBounds()
  updateWindowState((state) => {
    state.bounds = bounds
  })
}

function scheduleWindowBoundsSave(window: BrowserWindow): void {
  if (boundsSaveTimer) {
    clearTimeout(boundsSaveTimer)
  }
  boundsSaveTimer = setTimeout(() => {
    boundsSaveTimer = null
    saveWindowBounds(window)
  }, 250)
}

export function updateSettings(patch: Partial<Settings>): void {
  if (!settingsHandle) {
    return
  }
  settingsHandle.update((draft: Settings) => {
    Object.assign(draft, patch)
    if (draft.sidebarWidth < SIDEBAR_MIN_WIDTH) {
      draft.sidebarWidth = SIDEBAR_MIN_WIDTH
    }
    if (draft.sidebarWidth > SIDEBAR_MAX_WIDTH) {
      draft.sidebarWidth = SIDEBAR_MAX_WIDTH
    }
  })
  let animate = false
  if (patch.sidebarVisible !== undefined && patch.tabLayout === undefined) {
    animate = true
  }
  ctxRef?.layout.refresh({ animate })
  onSidebarPeekSettingsChange()
  if (patch.language !== undefined) {
    applyLocaleFromSettings()
  }
  ctxRef?.events.emit('settings.updated', patch)
}

export function isHtmlFullScreen(): boolean {
  const window = getCurrentWindow()
  if (!window) {
    return false
  }
  return entryFor(window).htmlFullScreen
}

export function setHtmlFullScreen(value: boolean): void {
  const window = getCurrentWindow()
  if (!window || window.isDestroyed()) {
    return
  }
  const entry = entryFor(window)
  if (entry.htmlFullScreen === value) {
    return
  }
  entry.htmlFullScreen = value
  if (!isBackgroundWindows()) {
    window.setFullScreen(value)
  }
  onSidebarPeekSettingsChange()
  ctxRef?.layout.refresh()
  ctxRef?.ui.notify()
}

export function focusMainContent(): void {
  const window = getCurrentWindow()
  if (!window || window.isDestroyed()) {
    return
  }
  window.webContents.focus()
}

export function isMainContent(webContents: Electron.WebContents): boolean {
  for (const window of liveWindows()) {
    if (window.webContents === webContents) {
      return true
    }
  }
  return false
}

export function registerRendererContents(contents: Electron.WebContents, windowId?: number): () => void {
  rendererOwners.set(contents, windowId ?? getCurrentWindowId())
  return () => {
    rendererOwners.delete(contents)
  }
}

export function getRendererContents(windowId?: number): Electron.WebContents[] {
  const target = windowId ?? getCurrentWindowId()
  const result: Electron.WebContents[] = []
  for (const [contents, owner] of rendererOwners) {
    if (contents.isDestroyed()) {
      rendererOwners.delete(contents)
      continue
    }
    if (target === 0 || owner === target) {
      result.push(contents)
    }
  }
  return result
}

export function isRendererContents(contents: Electron.WebContents): boolean {
  return rendererOwners.has(contents)
}

export function isAuxiliaryContent(contents: Electron.WebContents): boolean {
  for (const window of auxiliaryWindows) {
    if (!window.isDestroyed() && window.webContents === contents) {
      return true
    }
  }
  return false
}

export function shellPreloadPath(): string {
  return mainOutPath('preload', 'shell.js')
}

export function barePreloadPath(): string {
  return mainOutPath('preload', 'bare.js')
}

export interface AuxiliaryWindowOptions {
  title: string
  width: number
  height: number
  minWidth: number
  minHeight: number
  x?: number
  y?: number
  trafficLightPosition?: { x: number; y: number }
  fixed?: boolean
  parent?: BrowserWindow
}

export function createAuxiliaryWindow(page: 'settings' | 'downloads' | 'welcome', options: AuxiliaryWindowOptions): BrowserWindow {
  const window = new BrowserWindow({
    width: options.width,
    height: options.height,
    minWidth: options.minWidth,
    minHeight: options.minHeight,
    x: options.x,
    y: options.y,
    title: options.title,
    show: false,
    ...shellWindowDriver.auxiliaryWindowChromeOptions(options.trafficLightPosition, windowTheme),
    resizable: !options.fixed,
    minimizable: !options.fixed,
    maximizable: !options.fixed,
    fullscreenable: !options.fixed,
    parent: options.parent,
    ...backgroundWindowOptions(),
    webPreferences: {
      preload: barePreloadPath(),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
      v8CacheOptions: 'bypassHeatCheck'
    }
  })
  auxiliaryWindows.add(window)
  auxiliaryPages.set(window, page)
  shellWindowDriver.configureWindow(window)
  window.once('ready-to-show', () => {
    if (!window.isDestroyed()) {
      presentWindow(window)
    }
  })
  window.on('closed', () => {
    auxiliaryWindows.delete(window)
  })
  loadRenderer(window, page)
  ctxRef?.ui.notify()
  return window
}

let settingsSection = 'general'
let settingsSectionRequest = 0

export function openSettings(section?: string): void {
  if (!ctxRef) {
    return
  }
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    if (section) {
      settingsSection = section
      settingsSectionRequest += 1
      ctxRef.ui.notify()
    }
    presentWindow(settingsWindow)
    return
  }
  if (section) {
    settingsSection = section
  } else {
    settingsSection = 'general'
  }
  settingsSectionRequest += 1
  settingsWindow = createAuxiliaryWindow('settings', {
    title: t('Pola settings'),
    width: 880,
    height: 680,
    minWidth: 640,
    minHeight: 480,
    trafficLightPosition: { x: 16, y: 15 }
  })
  settingsWindow.on('closed', () => {
    settingsWindow = null
    ctxRef?.events.emit('settings.closed')
  })
}

export function closeSettings(): void {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.close()
  }
}

export function isSettingsSection(section: string): boolean {
  return SECTIONS_WITH_DEEP_LINK.includes(section)
}

const SECTIONS_WITH_DEEP_LINK = ['general', 'profiles', 'spaces', 'appearance', 'panel', 'keybindings', 'extensions', 'downloads', 'search', 'history', 'passwords', 'sync', 'statistics', 'memory', 'import', 'license', 'about']

export type RendererPage = 'sidebar' | 'settings' | 'downloads' | 'newtab' | 'linkpreview' | 'panelresizer' | 'sidebaredge' | 'tabdrop' | 'welcome' | 'sitesettings' | 'passwords' | 'tabspanel'

export function loadRendererContents(contents: Electron.WebContents, page: RendererPage): void {
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (!devUrl) {
    void contents.loadFile(mainOutPath('renderer', page, 'index.html'))
    return
  }
  void contents.loadURL(`${devUrl}/${page}/index.html`)
}

export function loadRenderer(window: BrowserWindow, page: RendererPage): void {
  loadRendererContents(window.webContents, page)
}

export function openExternal(url: string): void {
  void shell.openExternal(url)
}

function syncAllWindowThemes(): void {
  for (const window of liveWindows()) {
    shellWindowDriver.applyWindowTheme(window, windowTheme)
  }
  for (const aux of auxiliaryWindows) {
    if (!aux.isDestroyed()) {
      shellWindowDriver.applyWindowTheme(aux, windowTheme)
    }
  }
}

function updateWindowThemeFromEvent(payload: unknown): void {
  if (!payload || typeof payload !== 'object') {
    return
  }
  const data = payload as {
    dark?: unknown
    vars?: Record<string, string>
    material?: WindowMaterial
  }
  const dark = typeof data.dark === 'boolean' ? data.dark : nativeTheme.shouldUseDarkColors
  const symbolColor = data.vars?.label
  let backgroundColor: string | undefined
  if (data.material && !data.material.vibrancy) {
    backgroundColor = data.material.backgroundColor
  }
  windowTheme = { dark, symbolColor, backgroundColor }
  syncAllWindowThemes()
}

export function registerShell(ctx: FeatureContext): void {
  ctxRef = ctx
  const defaultSettings: Settings = {
    language: 'system',
    searchEngine: 'google',
    customSearchUrl: '',
    downloadDir: app.getPath('downloads'),
    downloadPrompt: 'confirm',
    sidebarWidth: 268,
    sidebarVisible: true,
    suggestionsEnabled: true,
    statisticsEnabled: true,
    historyEnabled: true
  }
  settingsHandle = ctx.store.register<Settings>('settings', {
    version: 7,
    schema: settingsSchema,
    createDefault: () => ({ ...defaultSettings }),
    migrate: migrateSettingsSlice
  })
  windowStateHandle = ctx.store.register<WindowState>('window', {
    version: 1,
    schema: windowStateSchema,
    createDefault: createDefaultWindowState
  })
  ctx.layout.registerRegion('chrome-top', () => {
    if (usesTopTabs()) {
      return TOP_TABS_CHROME_HEIGHT
    }
    return shellWindowDriver.topChromeHeight()
  })
  ctx.layout.registerRegion('left', () => {
    if (usesTopTabs()) {
      return 0
    }
    return readSettings().sidebarWidth
  })
  ctx.layout.registerRegion('content-gutter', () => {
    if (readSettings().framedContent === true) {
      return CONTENT_GUTTER
    }
    return 0
  })
  ctx.events.on('theme.updated', updateWindowThemeFromEvent)
  ctx.events.on('locale.updated', () => {
    shellWindowDriver.installAppActions({
      newWindowLabel: t('New window'),
      newWindow: () => void ctxRef?.commands.execute('window.new', undefined, { source: 'dock' })
    })
    for (const window of liveWindows()) {
      window.setTitle(windowTitles.get(window.id) || app.getName())
    }
    for (const window of auxiliaryWindows) {
      if (window.isDestroyed()) {
        continue
      }
      const page = auxiliaryPages.get(window)
      if (page === 'settings') {
        window.setTitle(t('Pola settings'))
      } else if (page === 'downloads') {
        window.setTitle(t('Downloads'))
      } else if (page === 'welcome') {
        window.setTitle(t('Welcome to Pola'))
      }
    }
  })
  windowTheme = { dark: nativeTheme.shouldUseDarkColors }
  ctx.view.register(() => ({
    windowId: getCurrentWindowId(),
    locale: currentLocaleFromSettings(),
    settings: readSettings(),
    contentFrame: contentFrame(ctx.layout.compute()),
    homeDir: app.getPath('home'),
    htmlFullScreen: isHtmlFullScreen(),
    windowCount: liveWindows().length,
    windowChromeTop: usesTopTabs() ? TOP_TABS_CHROME_HEIGHT : shellWindowDriver.topChromeHeight(),
    nativeBackdrop: shellWindowDriver.supportsNativeBackdrop(),
    sidebarShown: !usesTopTabs() && (readSettings().sidebarVisible || ctx.layout.isSidebarHeld()),
    sidebarPeek: isSidebarPeeking(),
    settingsSection,
    settingsSectionRequest,
    sidebarAnimating: ctx.layout.compute().sidebarAnimating,
    containerReady: true
  }))
  ctx.commands.register({
    id: 'shell.openSettings',
    title: 'Open settings',
    category: 'Pola',
    defaultKeys: 'Cmd+,',
    scope: 'any',
    schema: z.object({ section: z.string().optional() }).optional(),
    run: (args) => {
      let section: string | undefined
      if (args?.section && isSettingsSection(args.section)) {
        section = args.section
      }
      openSettings(section)
      return true
    }
  })
  ctx.commands.register({
    id: 'shell.focusMainWindow',
    title: 'Show the main window',
    category: 'Pola',
    scope: 'any',
    schema: z.undefined(),
    run: () => {
      const window = getMainWindow()
      if (!window || window.isDestroyed()) {
        return false
      }
      presentWindow(window)
      return true
    }
  })
  ctx.commands.register({
    id: 'shell.closeSettings',
    title: 'Close settings',
    category: 'Pola',
    scope: 'any',
    schema: z.undefined(),
    run: () => {
      closeSettings()
      return true
    }
  })
  ctx.commands.register({
    id: 'shell.updateSettings',
    title: 'Update settings',
    category: 'Pola',
    scope: 'any',
    schema: z.object({
      patch: z.object({
        language: languageSettingSchema.optional(),
        searchEngine: z.string().optional(),
        customSearchUrl: z.string().optional(),
        downloadDir: z.string().optional(),
        downloadPrompt: downloadPromptSchema.optional(),
        sidebarWidth: z.number().optional(),
        sidebarVisible: z.boolean().optional(),
        suggestionsEnabled: z.boolean().optional(),
        statisticsEnabled: z.boolean().optional(),
        historyEnabled: z.boolean().optional(),
        essentialsSiteColors: z.boolean().optional(),
        launchGlow: z.boolean().optional(),
        tabLayout: tabLayoutSchema.optional(),
        framedContent: z.boolean().optional(),
        sharedWindowTabs: z.boolean().optional()
      })
    }),
    run: (args) => {
      updateSettings(args.patch)
      return true
    }
  })
  ctx.commands.register({
    id: 'shell.setSharedWindowTabs',
    title: 'Same tabs in every window',
    category: 'Pola',
    scope: 'any',
    schema: z.object({ enabled: z.boolean() }),
    run: async (args) => {
      if (args.enabled && liveWindows().length > 1) {
        const answer = await showMessage(BrowserWindow.getFocusedWindow() ?? getLastFocusedWindow(), {
          type: 'question',
          title: t('Same tabs in every window'),
          message: t('Other open windows will switch to the main window’s spaces and tabs.'),
          buttons: [t('Enable'), t('Cancel')],
          defaultId: 0,
          cancelId: 1
        })
        if (answer.response !== 0) {
          return false
        }
      }
      updateSettings({ sharedWindowTabs: args.enabled })
      return true
    }
  })
  ctx.commands.register({
    id: 'shell.toggleTabLayout',
    title: 'Show tabs at the top',
    category: 'Pola',
    scope: 'browser',
    schema: z.undefined(),
    run: () => {
      if (isHtmlFullScreen()) {
        return false
      }
      let next: TabLayout = 'top'
      if (readSettings().tabLayout === 'top') {
        next = 'sidebar'
      }
      updateSettings({ tabLayout: next })
      return true
    }
  })
  ctx.commands.register({
    id: 'shell.claimLaunchGlow',
    title: 'Claim launch glow',
    category: 'Pola',
    schema: z.object({ ready: z.boolean() }),
    run: (args) => {
      const window = getCurrentWindow()
      if (!window || window.isDestroyed() || window.id !== primaryWindowId) {
        return false
      }
      const settings = readSettings()
      const instantForTests = process.env.POLA_E2E === '1' && process.env.POLA_E2E_MOTION !== '1'
      const fullScreen = window.isFullScreen() || windowStateHandle?.get().fullScreen === true
      let visible = settings.sidebarVisible
      if (settings.tabLayout === 'top') {
        visible = true
      }
      return claimLaunchGlow(args.ready && settings.launchGlow !== false && visible && !fullScreen && !instantForTests)
    }
  })
  ctx.commands.register({
    id: 'shell.chooseDownloadDir',
    title: 'Choose download folder',
    category: 'Pola',
    scope: 'any',
    schema: z.undefined(),
    run: async () => {
      const result = await dialog.showOpenDialog({
        properties: ['openDirectory', 'createDirectory'],
        defaultPath: readSettings().downloadDir
      })
      if (result.canceled || result.filePaths.length === 0) {
        return null
      }
      updateSettings({ downloadDir: result.filePaths[0] })
      return result.filePaths[0]
    }
  })
  ctx.commands.register({
    id: 'shell.setSidebarWidth',
    title: 'Set sidebar width',
    category: 'Pola',
    schema: z.object({ width: z.number() }),
    run: (args) => {
      updateSettings({ sidebarWidth: Math.round(args.width) })
      return true
    }
  })
  ctx.commands.register({
    id: 'window.new',
    title: 'New window',
    category: 'Pola',
    defaultKeys: 'Cmd+N',
    scope: 'any',
    schema: z.object({ url: z.string().optional() }).optional(),
    run: (args) => {
      if (!ctxRef) {
        return false
      }
      const window = createBrowserWindow(ctxRef, { url: args?.url })
      if (!window) {
        return false
      }
      return true
    }
  })
  ctx.commands.register({
    id: 'window.close',
    title: 'Close window',
    category: 'Pola',
    defaultKeys: 'Shift+Cmd+W',
    scope: 'any',
    schema: z.undefined(),
    run: () => {
      const window = getCurrentWindow()
      if (!window || window.isDestroyed()) {
        return false
      }
      window.close()
      return true
    }
  })
  registerSidebar(ctx, {
    isHtmlFullScreen,
    isSidebarVisible: () => readSettings().sidebarVisible,
    isTopTabs: () => usesTopTabs(),
    setSidebarVisible: (visible) => updateSettings({ sidebarVisible: visible })
  })
  app.on('before-quit', () => {
    quitting = true
  })
}

export { cancelLaunchGlow, launchGlowPhase } from './launchGlow'

export interface CreateBrowserWindowOptions {
  url?: string
  background?: boolean
  slot?: string
  restored?: boolean
  bounds?: { x: number; y: number; width: number; height: number }
  maximized?: boolean
  fullScreen?: boolean
}

export function createBrowserWindow(ctx: FeatureContext, options?: CreateBrowserWindowOptions): BrowserWindow | null {
  if (!ctxRef) {
    return null
  }
  const live = liveWindows()
  const isFirst = live.length === 0
  let slot = options?.slot ?? null
  if (!slot) {
    if (isFirst || !windowIdBySlot.has('main')) {
      slot = 'main'
    } else {
      while (windowIdBySlot.has(`w${nextSecondaryIndex}`)) {
        nextSecondaryIndex += 1
      }
      slot = `w${nextSecondaryIndex}`
      nextSecondaryIndex += 1
    }
  }
  const isPrimarySlot = slot === 'main'
  const savedState = windowStateHandle?.get() ?? createDefaultWindowState()
  const savedRecord = getSavedWindow(slot)
  const savedBounds = options?.bounds ?? (isPrimarySlot ? savedState.bounds ?? null : savedRecord?.bounds ?? null)
  let width = 1320
  let height = 860
  if (savedBounds) {
    width = savedBounds.width
    height = savedBounds.height
  }
  const previous = getCurrentWindow() ?? getLastFocusedWindow()
  const windowOptions: Electron.BrowserWindowConstructorOptions = {
    width,
    height,
    minWidth: 680,
    minHeight: 440,
    title: app.getName(),
    show: false,
    ...shellWindowDriver.mainWindowChromeOptions(windowTheme),
    ...backgroundWindowOptions(),
    webPreferences: {
      preload: shellPreloadPath(),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
      v8CacheOptions: 'bypassHeatCheck'
    }
  }
  if (savedBounds && shellWindowDriver.supportsWindowPosition()) {
    windowOptions.x = savedBounds.x
    windowOptions.y = savedBounds.y
  } else if (!isFirst && previous && !previous.isDestroyed() && shellWindowDriver.supportsWindowPosition()) {
    const bounds = previous.getNormalBounds()
    windowOptions.x = bounds.x + 28
    windowOptions.y = bounds.y + 28
  }
  const window = new BrowserWindow(windowOptions)
  const entry = entryFor(window)
  entry.slot = slot
  entry.htmlFullScreen = false
  entry.initialBounds = savedBounds ?? null
  windows.set(window.id, window)
  windowIdBySlot.set(slot, window.id)
  windowEntries.set(window.id, entry)
  if (isPrimarySlot) {
    primaryWindowId = window.id
  }
  setLastFocusedWindowId(window.id)
  const bind = <T extends (...args: never[]) => unknown>(fn: T): T => {
    return ((...args: Parameters<T>) => runWithWindowContext(window.id, () => fn(...args))) as T
  }

  shellWindowDriver.configureWindow(window)
  const onNativeThemeUpdated = (): void => {
    if (windowTheme.dark === nativeTheme.shouldUseDarkColors) {
      return
    }
    windowTheme = { ...windowTheme, dark: nativeTheme.shouldUseDarkColors }
    syncAllWindowThemes()
  }
  nativeTheme.on('updated', onNativeThemeUpdated)

  const updateContentBounds = (): void => {
    if (window.isDestroyed()) {
      entry.contentBounds = null
      return
    }
    try {
      entry.contentBounds = window.getContentBounds()
    } catch {
      entry.contentBounds = null
    }
  }
  updateContentBounds()

  const syncTrafficLights = bind(() => {
    if (getCurrentWindowId() !== window.id) {
      return
    }
    const { sidebarWidth, windowWidth } = ctx.layout.compute()
    const sidebarOpen = readSettings().sidebarVisible || ctx.layout.isSidebarHeld()
    let shown = sidebarOpen && sidebarWidth >= SIDEBAR_TRAFFIC_LIGHTS_MIN_WIDTH
    if (usesTopTabs()) {
      shown = true
    }
    shellWindowDriver.applySidebarTrafficLights(window, {
      shown,
      side: ctx.layout.getSidebarPosition(),
      windowWidth
    })
  })
  ctx.layout.onChange(syncTrafficLights)
  syncTrafficLights()

  window.once(
    'ready-to-show',
    bind(() => {
      if (window.isDestroyed()) {
        return
      }
      updateContentBounds()
      presentWindow(window)
      ctx.layout.refresh()
      if (isBackgroundWindows()) {
        return
      }
      if (isPrimarySlot && isFirst) {
        if (savedState.fullScreen) {
          window.setFullScreen(true)
        } else if (savedState.maximized) {
          window.maximize()
        }
      } else if (options?.fullScreen) {
        window.setFullScreen(true)
      } else if (options?.maximized) {
        window.maximize()
      }
    })
  )
  window.on(
    'focus',
    bind(() => {
      setLastFocusedWindowId(window.id)
    })
  )
  window.on('close', bind(() => {
    saveWindowBounds(window)
    if (quitting || closingApp) {
      return
    }
    ctxRef?.events.emit('window.before-close', { windowId: window.id })
  }))
  window.on('resize', bind(() => {
    updateContentBounds()
    ctxRef?.layout.refresh()
    scheduleWindowBoundsSave(window)
  }))
  window.on('move', bind(() => {
    updateContentBounds()
    scheduleWindowBoundsSave(window)
  }))
  window.on('maximize', bind(() => {
    updateContentBounds()
    if (isPrimarySlot) {
      updateWindowState((state) => {
        state.maximized = true
      })
    }
  }))
  window.on('unmaximize', bind(() => {
    updateContentBounds()
    if (isPrimarySlot) {
      updateWindowState((state) => {
        state.maximized = false
      })
    }
  }))
  window.on('enter-full-screen', bind(() => {
    updateContentBounds()
    ctxRef?.layout.refresh()
    if (isPrimarySlot) {
      updateWindowState((state) => {
        state.fullScreen = true
      })
    }
  }))
  window.on('leave-full-screen', bind(() => {
    updateContentBounds()
    ctxRef?.layout.refresh()
    if (isPrimarySlot) {
      updateWindowState((state) => {
        state.fullScreen = false
      })
    }
  }))
  window.on('closed', () => {
    nativeTheme.off('updated', onNativeThemeUpdated)
    runWithWindowContext(window.id, () => {
      const bounds = window.isDestroyed() ? null : window.getNormalBounds()
      void bounds
      ctxRef?.events.emit('window.closed', { windowId: window.id, slot, primary: isPrimarySlot })
    })
    windows.delete(window.id)
    windowEntries.delete(window.id)
    windowTitles.delete(window.id)
    windowIdBySlot.delete(slot)
    if (primaryWindowId === window.id) {
      primaryWindowId = null
    }
    if (lastFocusedWindowId === window.id) {
      setLastFocusedWindowId(null)
    }
    if (!quitting) {
      removeWindowRecord(slot, true)
    }
    ctxRef?.ui.notify()
    if (liveWindows().length === 0) {
      closingApp = true
      app.quit()
    }
  })

  const windowId = window.id
  loadRenderer(window, 'sidebar')
  runWithWindowContext(windowId, () => {
    ctx.events.emit('window.created', {
      windowId,
      slot,
      isPrimary: isPrimarySlot,
      fromWindowId: previous && !previous.isDestroyed() ? previous.id : null,
      initial: isFirst,
      restored: options?.restored === true
    })
    ctx.layout.refresh()
    if (options?.url) {
      void ctxRef?.commands.execute('tabs.create', { url: options.url }, { source: 'system' })
    }
  })
  if (!isPrimarySlot) {
    saveWindowRecord(slot, {
      open: true,
      bounds: savedBounds ?? undefined,
      maximized: options?.maximized,
      fullScreen: options?.fullScreen
    })
  }
  return window
}

export function restoreSecondaryWindows(ctx: FeatureContext): void {
  for (const slot of getRestorableWindowSlots()) {
    const record = getSavedWindow(slot)
    if (!record) {
      continue
    }
    createBrowserWindow(ctx, {
      slot,
      restored: true,
      bounds: record.bounds,
      maximized: record.maximized,
      fullScreen: record.fullScreen
    })
  }
}

export function reopenLastClosedWindow(ctx: FeatureContext): boolean {
  const record = getLastClosedWindow()
  if (!record) {
    return false
  }
  clearLastClosedWindow()
  const window = createBrowserWindow(ctx, {
    slot: record.slot,
    restored: true,
    bounds: record.bounds,
    maximized: record.maximized,
    fullScreen: record.fullScreen
  })
  return window !== null
}

export function startShell(ctx: FeatureContext): void {
  ctx.layout.setWindowContext({
    currentId: () => getCurrentWindowId(),
    withWindow: (id, fn) => runWithWindowContext(id, fn),
    ids: () => liveWindows().map((window) => window.id)
  })
  ctx.layout.setWindowProvider(() => {
    const window = getCurrentWindow()
    const entry = window ? entryFor(window) : null
    const htmlFullScreen = entry?.htmlFullScreen ?? false
    const sidebarVisible = !htmlFullScreen && !usesTopTabs() && readSettings().sidebarVisible
    if (!window || window.isDestroyed()) {
      return { width: 1200, height: 800, htmlFullScreen, sidebarVisible }
    }
    let bounds = entry?.contentBounds ?? null
    if (!bounds) {
      try {
        bounds = window.getContentBounds()
        if (entry) {
          entry.contentBounds = bounds
        }
      } catch {
        bounds = null
      }
    }
    if (!bounds) {
      return { width: 1200, height: 800, htmlFullScreen, sidebarVisible }
    }
    return {
      width: bounds.width,
      height: bounds.height,
      htmlFullScreen,
      sidebarVisible
    }
  })
  setupSidebarPeek(ctx, {
    getWindow: getCurrentWindow,
    isHtmlFullScreen,
    isSidebarVisible: () => usesTopTabs() || readSettings().sidebarVisible,
    preloadPath: barePreloadPath,
    loadEdgeRenderer: (contents) => loadRendererContents(contents, 'sidebaredge'),
    registerRenderer: registerRendererContents,
    focusMainContent
  })
  createBrowserWindow(ctx)
  shellWindowDriver.installAppActions({
    newWindowLabel: t('New window'),
    newWindow: () => void ctxRef?.commands.execute('window.new', undefined, { source: 'app-actions' })
  })
  ctx.layout.configureMotion({
    isInstant: () => {
      if (process.env.POLA_E2E === '1' && process.env.POLA_E2E_MOTION !== '1') {
        return true
      }
      try {
        return systemPreferences.getAnimationSettings().prefersReducedMotion
      } catch {
        return false
      }
    }
  })
}
