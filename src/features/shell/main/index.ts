import { BrowserWindow, app, dialog, nativeTheme, shell, systemPreferences } from 'electron'
import { z } from 'zod'
import { SIDEBAR_MAX_WIDTH, SIDEBAR_MIN_WIDTH, SIDEBAR_TRAFFIC_LIGHTS_MIN_WIDTH } from '@/shared/common/constants'
import { languageSettingSchema, downloadPromptSchema, migrateSettingsSlice, settingsSchema } from '@/shared/common/settings'
import { resolveLocale } from '@/shared/common/i18n'
import { setMainLocale, t } from '@/shared/main/i18n'
import type { Settings, WindowMaterial } from '@/shared/common/types'
import { createDefaultWindowState, windowStateSchema, type WindowState } from '@/shared/common/window-state'
import { mainOutPath } from '@/shared/main/app-paths'
import { backgroundWindowOptions, isBackgroundWindows, presentWindow } from '@/shared/main/background-windows'
import type { FeatureContext } from '@/shared/main/feature'
import type { SliceHandle } from '@/shared/main/store'
import { registerSidebar } from './sidebar'
import { shellWindowDriver, type WindowThemeOverlay } from './platform'
import { isSidebarPeeking, onSidebarPeekSettingsChange, setupSidebarPeek } from './sidebarPeek'

let ctxRef: FeatureContext | null = null
let mainWindow: BrowserWindow | null = null
let settingsWindow: BrowserWindow | null = null
const auxiliaryWindows = new Set<BrowserWindow>()
const auxiliaryPages = new WeakMap<BrowserWindow, 'settings' | 'downloads' | 'welcome'>()
let settingsHandle: SliceHandle<Settings> | null = null
let windowStateHandle: SliceHandle<WindowState> | null = null
let htmlFullScreen = false
let cachedContentBounds: Electron.Rectangle | null = null
let quitting = false
let closing = false
let windowTheme: WindowThemeOverlay = { dark: false }

function syncAllWindowThemes(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    shellWindowDriver.applyWindowTheme(mainWindow, windowTheme)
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

export function getMainWindow(): BrowserWindow | null {
  return mainWindow
}

export function isMainWindowClosing(): boolean {
  if (quitting || closing) {
    return true
  }
  return !mainWindow || mainWindow.isDestroyed()
}

export function getMainWebContentsId(): number | null {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return null
  }
  return mainWindow.webContents.id
}

export function getSettings(): ReturnType<typeof readSettings> {
  return readSettings()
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
  ctxRef?.layout.refresh({ animate: patch.sidebarVisible !== undefined })
  onSidebarPeekSettingsChange()
  if (patch.language !== undefined) {
    applyLocaleFromSettings()
  }
  ctxRef?.events.emit('settings.updated', patch)
}

export function isHtmlFullScreen(): boolean {
  return htmlFullScreen
}

export function setHtmlFullScreen(value: boolean): void {
  if (htmlFullScreen === value) {
    return
  }
  htmlFullScreen = value
  if (!isBackgroundWindows() && mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setFullScreen(value)
  }
  onSidebarPeekSettingsChange()
  ctxRef?.layout.refresh()
  ctxRef?.ui.notify()
}

export function focusMainContent(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return
  }
  mainWindow.webContents.focus()
}

export function isMainContent(webContents: Electron.WebContents): boolean {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return false
  }
  return mainWindow.webContents === webContents
}

const rendererContents = new Set<Electron.WebContents>()

export function registerRendererContents(contents: Electron.WebContents): () => void {
  rendererContents.add(contents)
  return () => {
    rendererContents.delete(contents)
  }
}

export function getRendererContents(): Electron.WebContents[] {
  return [...rendererContents].filter((contents) => !contents.isDestroyed())
}

export function isRendererContents(contents: Electron.WebContents): boolean {
  return rendererContents.has(contents)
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

const SECTIONS_WITH_DEEP_LINK = ['general', 'profiles', 'appearance', 'panel', 'keybindings', 'extensions', 'downloads', 'search', 'history', 'sync', 'statistics', 'memory', 'import', 'license', 'about']

export function isSettingsContents(webContents: Electron.WebContents): boolean {
  if (!settingsWindow || settingsWindow.isDestroyed()) {
    return false
  }
  return settingsWindow.webContents === webContents
}

export type RendererPage = 'sidebar' | 'settings' | 'downloads' | 'newtab' | 'panelresizer' | 'sidebaredge' | 'tabdrop' | 'welcome'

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
  ctx.layout.registerRegion('chrome-top', () => shellWindowDriver.topChromeHeight())
  ctx.layout.registerRegion('left', () => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      return readSettings().sidebarWidth
    }
    return readSettings().sidebarWidth
  })
  ctx.events.on('theme.updated', updateWindowThemeFromEvent)
  ctx.events.on('locale.updated', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setTitle(app.getName())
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
    locale: currentLocaleFromSettings(),
    settings: readSettings(),
    homeDir: app.getPath('home'),
    htmlFullScreen,
    windowChromeTop: shellWindowDriver.topChromeHeight(),
    nativeBackdrop: shellWindowDriver.supportsNativeBackdrop(),
    sidebarShown: readSettings().sidebarVisible || ctx.layout.isSidebarHeld(),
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
        historyEnabled: z.boolean().optional()
      })
    }),
    run: (args) => {
      updateSettings(args.patch)
      return true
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
  registerSidebar(ctx, {
    isHtmlFullScreen,
    isSidebarVisible: () => readSettings().sidebarVisible,
    setSidebarVisible: (visible) => updateSettings({ sidebarVisible: visible })
  })
  app.on('before-quit', () => {
    quitting = true
  })
}

export function startShell(ctx: FeatureContext): void {
  const savedState = windowStateHandle?.get() ?? createDefaultWindowState()
  let width = 1320
  let height = 860
  if (savedState.bounds) {
    width = savedState.bounds.width
    height = savedState.bounds.height
  }
  const options: Electron.BrowserWindowConstructorOptions = {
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
  if (savedState.bounds) {
    options.x = savedState.bounds.x
    options.y = savedState.bounds.y
  }
  const window = new BrowserWindow(options)
  mainWindow = window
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
      cachedContentBounds = null
      return
    }
    try {
      cachedContentBounds = window.getContentBounds()
    } catch {
      cachedContentBounds = null
    }
  }
  updateContentBounds()
  const syncTrafficLights = () => {
    let shown = readSettings().sidebarVisible || ctx.layout.isSidebarHeld()
    if (ctx.layout.getSidebarPosition() === 'left') {
      shown = shown && ctx.layout.compute().sidebarWidth >= SIDEBAR_TRAFFIC_LIGHTS_MIN_WIDTH
    }
    shellWindowDriver.applySidebarTrafficLights(window, shown)
  }
  ctx.layout.onChange(syncTrafficLights)
  syncTrafficLights()
  window.once('ready-to-show', () => {
    if (window.isDestroyed()) {
      return
    }
    updateContentBounds()
    presentWindow(window)
    ctx.layout.refresh()
    if (isBackgroundWindows()) {
      return
    }
    if (savedState.fullScreen) {
      window.setFullScreen(true)
    } else if (savedState.maximized) {
      window.maximize()
    }
  })
  window.on('close', () => {
    closing = true
    saveWindowBounds(window)
  })
  window.on('resize', () => {
    updateContentBounds()
    ctx.layout.refresh()
    scheduleWindowBoundsSave(window)
  })
  window.on('move', () => {
    updateContentBounds()
    scheduleWindowBoundsSave(window)
  })
  window.on('maximize', () => {
    updateContentBounds()
    updateWindowState((state) => {
      state.maximized = true
    })
  })
  window.on('unmaximize', () => {
    updateContentBounds()
    updateWindowState((state) => {
      state.maximized = false
    })
  })
  window.on('enter-full-screen', () => {
    updateContentBounds()
    ctx.layout.refresh()
    updateWindowState((state) => {
      state.fullScreen = true
    })
  })
  window.on('leave-full-screen', () => {
    updateContentBounds()
    ctx.layout.refresh()
    updateWindowState((state) => {
      state.fullScreen = false
    })
  })
  window.on('closed', () => {
    nativeTheme.off('updated', onNativeThemeUpdated)
    closing = true
    cachedContentBounds = null
    ctx.layout.stopMotion()
    mainWindow = null
    if (!quitting) {
      quitting = true
      app.quit()
    }
  })
  ctx.layout.setWindowProvider(() => {
    const sidebarVisible = !htmlFullScreen && readSettings().sidebarVisible
    if (!mainWindow || mainWindow.isDestroyed()) {
      return { width: 1200, height: 800, htmlFullScreen, sidebarVisible }
    }
    let bounds = cachedContentBounds
    if (!bounds) {
      try {
        bounds = mainWindow.getContentBounds()
        cachedContentBounds = bounds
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
    getWindow: getMainWindow,
    isHtmlFullScreen,
    isSidebarVisible: () => readSettings().sidebarVisible,
    preloadPath: barePreloadPath,
    loadEdgeRenderer: (contents) => loadRendererContents(contents, 'sidebaredge'),
    registerRenderer: registerRendererContents,
    focusMainContent
  })
  loadRenderer(window, 'sidebar')
  ctx.layout.refresh()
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
