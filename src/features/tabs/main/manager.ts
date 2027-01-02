import { t } from '@/shared/main/i18n'
import { Menu, clipboard, nativeImage, type ContextMenuParams, type MenuItem } from 'electron'
import { WebContentsView } from 'electron'
import type { WebContents } from 'electron'
import { MAX_HISTORY_ENTRIES } from '@/shared/common/constants'
import { newId } from '@/shared/common/ids'
import { isPrivateProfileId } from '@/shared/common/profiles'
import { isThemeGalleryUrl, parseThemeLink } from '@/shared/common/theme-links'
import type { TabRuntime, TabView } from '@/shared/common/types'
import { hasAllowedScheme, isWebUrl, sameOrigin } from '@/shared/common/url'
import { backgroundWindowOptions, isBackgroundWindows, presentWindow } from '@/shared/main/background-windows'
import type { FeatureContext } from '@/shared/main/feature'
import { getWebAuthnMode } from '@/shared/main/web-authn-mode'
import {
  ensureIdentityReady,
  getProfile,
  getSession,
  isIdentityReady,
  profileIdentityArguments,
  resolveProfileId,
  siteProfileFor
} from '@/features/profiles/main'
import { mainOutPath } from '@/shared/main/app-paths'
import { getCurrentWindowId, getMainWindow, getWindowById, isHtmlFullScreen, isAppQuitting, runWithWindowContext, setHtmlFullScreen, setWindowTitle, withWindow } from '@/features/shell/main'
import { WEBAUTHN_MODE_ARGUMENT } from '@/features/webauthn/shared/contract'
import { createTabRecord, trimHistory, type TabsSlice } from './state'
import { decodeFavicon } from './favicon'
import { faviconCandidates, isSvgFaviconUrl } from './favicon-candidates'
import { declaredIconsFromHtml } from './favicon-html'
import { faviconTarget } from './favicon-policy'
import { ensureDevToolsDocked } from './devtools'
import { isPopupFeatures } from './popupFeatures'
import { SiteRouting } from './site-routing'
import { PREVIEW_CORNER_RADIUS, previewCardRect } from '@/features/link-preview/shared/bounds'
import { LOADING_BAR_DELAY_MS, LOADING_BAR_FINISH_MS } from '../shared/loadingBar'
import { LoadingBarController } from './loading-bar'
import type { LoadingBarVisualState } from './loading-bar'
import {
  commitPageLoad,
  crashPageLoad,
  createPageLoadState,
  failPageLoad,
  finishPageLoad,
  loadingBarNeedsFinish,
  loadingBarShownFor,
  loadingBarVisualFor,
  pageNavigating,
  pageViewVisible,
  startPageLoad
} from './page-loading'
import type { PageLoadState } from './page-loading'

const FAVICON_FETCH_TIMEOUT_MS = 8000
const FAVICON_PAGE_MAX_CHARS = 1_000_000
const FAVICON_BASE_WINDOW_MS = 5000
const FAVICON_SVG_MAX_CHARS = 64 * 1024
const FAVICON_CACHE_SIZE = 8
const RECOVER_ICON_CONCURRENCY = 6

function canViewFrameSource(url: string): boolean {
  return url.startsWith('http://') || url.startsWith('https://') || url.startsWith('file://')
}

const FAVICON_LINKS_SCRIPT = `(async () => {
  const iconTokens = ['icon', 'apple-touch-icon', 'apple-touch-icon-precomposed']
  const hrefs = []
  for (const link of Array.from(document.querySelectorAll('link[href]'))) {
    const rel = (link.getAttribute('rel') || '').toLowerCase().split(/\\s+/)
    if (!rel.some((token) => iconTokens.includes(token)) || !link.href) {
      continue
    }
    hrefs.push(link.href)
  }
  const blobToPng = (href) => new Promise((resolve) => {
    const image = new Image()
    image.onload = () => {
      try {
        const size = 32
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const context = canvas.getContext('2d')
        if (!context) {
          resolve(null)
          return
        }
        const sourceWidth = image.naturalWidth || size
        const sourceHeight = image.naturalHeight || size
        const scale = Math.min(size / sourceWidth, size / sourceHeight)
        const width = Math.max(1, Math.round(sourceWidth * scale))
        const height = Math.max(1, Math.round(sourceHeight * scale))
        context.drawImage(image, (size - width) / 2, (size - height) / 2, width, height)
        resolve(canvas.toDataURL('image/png'))
      } catch {
        resolve(null)
      }
    }
    image.onerror = () => resolve(null)
    image.src = href
  })
  const values = []
  const seen = new Set()
  for (const href of hrefs) {
    let value = href
    if (href.startsWith('blob:')) {
      value = await blobToPng(href)
    }
    if (!value || seen.has(value)) {
      continue
    }
    seen.add(value)
    values.push(value)
  }
  return values
})()`

export interface TabHooks {
  onTabCreated(tabId: string, webContents: WebContents): void
  onTabSelected(tabId: string, webContents: WebContents): void
  onTabRemoved(tabId: string, webContents: WebContents): void
  onTabMoved?(tabId: string, webContents: WebContents, window: Electron.BrowserWindow): void
  getContextMenuItems(webContents: WebContents, params: ContextMenuParams): MenuItem[]
}

export interface PopupTabRequest {
  url: string
  disposition: string
  profileId: string
}

export interface PopupTabResult {
  tabId: string
}

export type PopupTabHandler = (request: PopupTabRequest) => PopupTabResult | null
export type OpenUrlHandler = (url: string, background: boolean, profileId?: string | null) => void
export interface ProfileRoute {
  windowId: number
  tabId: string
  url: string
  profileId: string
  reuse: boolean
  background: boolean
  existingTabId?: string
}
export type FaviconCacheProvider = (profileId: string, url: string) => string
export type PageContextMenuHook = (
  webContents: WebContents,
  params: ContextMenuParams
) => Electron.MenuItemConstructorOptions[]

interface RuntimeEntry {
  view: WebContentsView | null
  webContentsId: number | null
  loading: boolean
  canGoBack: boolean
  canGoForward: boolean
  audible: boolean
  crashed: boolean
  faviconGeneration: number
  faviconPending: boolean
  faviconFoundGeneration: number
  faviconBaseUntil: number
  faviconRunning: Promise<void> | null
  faviconQueued: boolean
  faviconQueuedFinal: boolean
  faviconQueuedForce: boolean
  faviconQueuedChanged: boolean
  liveFavicon: string
  pendingNav: 'reload' | 'history' | null
  restoring: boolean
  /** The view waits for the profile identity and has not loaded the record yet. */
  initialLoadPending: boolean
  beforeNavigation: { favicon: string; liveFavicon: string; faviconUrls: string[] } | null
  lastNavIndex: number | null
  lastNavUrl: string | null
  bounds: { x: number; y: number; width: number; height: number } | null
  radius: number | null
  faviconUrls: string[]
  faviconPreviousUrls: string[]
  faviconCache: Map<string, string>
  pageLoad: PageLoadState
  barShown: boolean
  barShowTimer: ReturnType<typeof setTimeout> | null
  barHideTimer: ReturnType<typeof setTimeout> | null
}

const EMPTY_RUNTIME: TabRuntime = {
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
}

function firstHttpUrl(...urls: string[]): string | null {
  for (const url of urls) {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      return url
    }
  }
  return null
}

export function tabPreloadPath(): string {
  return mainOutPath('preload', 'tab.js')
}

let cachedTabArguments: string[] | null = null

function tabArguments(): string[] {
  if (!cachedTabArguments) {
    cachedTabArguments = [`${WEBAUTHN_MODE_ARGUMENT}${getWebAuthnMode()}`, ...profileIdentityArguments()]
  }
  return cachedTabArguments
}

export class TabManager {
  private ctx: FeatureContext
  private tabsHandle: { get(): TabsSlice; update(mutate: (draft: TabsSlice) => void): void }
  private runtimes = new Map<string, RuntimeEntry>()
  private tabByWebContentsId = new Map<number, string>()
  private activeTabByWindow = new Map<number, string | null>()
  private dockedByWindow = new Map<number, string | null>()
  private tabOwner = new Map<string, number>()
  private hooks: TabHooks | null = null
  private popupHandler: PopupTabHandler | null = null
  private openUrlHandler: OpenUrlHandler | null = null
  private faviconCacheProvider: FaviconCacheProvider | null = null
  private internalRemovalIds = new Set<number>()
  private backgroundAdoptions = new Set<string>()
  private previewByParent = new Map<string, string>()
  private previewOverlayByWindow = new Map<number, WebContentsView | null>()
  private pageContextMenuHooks: PageContextMenuHook[] = []
  private heldModifiers = new Map<number, Set<string>>()
  private startedAt = Date.now()
  private warmOrder: string[] = []
  private warmTimers = new Map<string, ReturnType<typeof setTimeout>>()
  private readonly warmKeep = 2
  private readonly warmGraceMs = 10000
  private spareViews = new Map<string, WebContentsView>()
  private spareTimers = new Map<string, ReturnType<typeof setTimeout>>()
  private switchRevealTimer: ReturnType<typeof setTimeout> | null = null
  private siteRouting = new SiteRouting()
  private attachedWindows = new Set<number>()
  private loadingBars = new Map<number, LoadingBarController>()

  private get activeTabId(): string | null {
    return this.activeTabByWindow.get(getCurrentWindowId()) ?? null
  }

  private set activeTabId(value: string | null) {
    this.activeTabByWindow.set(getCurrentWindowId(), value)
  }

  private get dockedTabId(): string | null {
    return this.dockedByWindow.get(getCurrentWindowId()) ?? null
  }

  private set dockedTabId(value: string | null) {
    this.dockedByWindow.set(getCurrentWindowId(), value)
  }

  getActiveTabIdForWindow(windowId: number): string | null {
    return this.activeTabByWindow.get(windowId) ?? null
  }

  getDockedTabIdForWindow(windowId: number): string | null {
    return this.dockedByWindow.get(windowId) ?? null
  }

  getWindowIdShowingTab(tabId: string): number | null {
    for (const [windowId, active] of this.activeTabByWindow) {
      if (active === tabId) {
        return windowId
      }
    }
    for (const [windowId, docked] of this.dockedByWindow) {
      if (docked === tabId) {
        return windowId
      }
    }
    return null
  }

  isActiveInOtherWindow(tabId: string): boolean {
    const owner = this.getWindowIdShowingTab(tabId)
    return owner !== null && owner !== getCurrentWindowId()
  }

  attachWindow(windowId: number): void {
    if (this.attachedWindows.has(windowId)) {
      return
    }
    this.attachedWindows.add(windowId)
    if (!this.activeTabByWindow.has(windowId)) {
      this.activeTabByWindow.set(windowId, null)
    }
    if (!this.dockedByWindow.has(windowId)) {
      this.dockedByWindow.set(windowId, null)
    }
    this.loadingBars.set(windowId, new LoadingBarController(this.ctx, windowId, () => this.loadingBarVisual()))
  }

  isWindowAttached(windowId: number): boolean {
    return this.attachedWindows.has(windowId)
  }

  attachedWindowCount(): number {
    return this.attachedWindows.size
  }

  private fallbackWindowId(): number {
    const current = getCurrentWindowId()
    if (this.attachedWindows.has(current) && getWindowById(current)) {
      return current
    }
    for (const windowId of this.attachedWindows) {
      if (getWindowById(windowId)) {
        return windowId
      }
    }
    if (getWindowById(this.windowId)) {
      return this.windowId
    }
    return getMainWindow()?.id ?? this.windowId
  }

  getOwnerWindowId(tabId: string): number {
    const owner = this.tabOwner.get(tabId)
    if (owner !== undefined && getWindowById(owner)) {
      return owner
    }
    const showing = this.getWindowIdShowingTab(tabId)
    if (showing !== null && getWindowById(showing)) {
      return showing
    }
    return this.fallbackWindowId()
  }

  detachWindow(windowId: number): void {
    if (!this.attachedWindows.has(windowId)) {
      return
    }
    this.attachedWindows.delete(windowId)
    const bar = this.loadingBars.get(windowId)
    if (bar) {
      bar.destroy()
      this.loadingBars.delete(windowId)
    }
    this.releaseSpareViews(windowId)
    this.activeTabByWindow.delete(windowId)
    this.dockedByWindow.delete(windowId)
    this.previewOverlayByWindow.delete(windowId)
    const window = getWindowById(windowId)
    for (const [tabId, owner] of [...this.tabOwner]) {
      if (owner !== windowId) {
        continue
      }
      const entry = this.runtimes.get(tabId)
      const view = entry?.view
      if (view) {
        try {
          if (view.getVisible()) {
            view.setVisible(false)
          }
        } catch {
          // view may be closing
        }
        if (window) {
          try {
            window.contentView.removeChildView(view)
          } catch {
            // ignore
          }
        }
      }
      this.tabOwner.delete(tabId)
    }
  }

  setTabsHandle(handle: { get(): TabsSlice; update(mutate: (draft: TabsSlice) => void): void }): void {
    this.tabsHandle = handle
  }

  private syncWindowTitle(tabId: string | null): void {
    if (!tabId) {
      setWindowTitle(null)
      return
    }
    const record = this.getRecord(tabId)
    if (!record) {
      setWindowTitle(null)
      return
    }
    setWindowTitle(record.title || record.url || null, isPrivateProfileId(record.profileId))
  }

  getWindowOfTab(tabId: string): Electron.BrowserWindow | null {
    const owner = getWindowById(this.getOwnerWindowId(tabId))
    if (owner) {
      return owner
    }
    return getMainWindow()
  }

  private attachTabView(tabId: string, view: WebContentsView, window: Electron.BrowserWindow): void {
    const previousId = this.tabOwner.get(tabId)
    if (previousId === window.id) {
      return
    }
    if (previousId !== undefined) {
      const previous = getWindowById(previousId)
      if (previous && previous.id !== window.id) {
        try {
          previous.contentView.removeChildView(view)
        } catch {
          // ignore
        }
      }
    }
    window.contentView.addChildView(view)
    this.tabOwner.set(tabId, window.id)
    const entry = this.runtimes.get(tabId)
    if (entry) {
      entry.bounds = null
    }
    if (previousId !== undefined && previousId !== window.id) {
      try {
        this.hooks?.onTabMoved?.(tabId, view.webContents, window)
      } catch {
        // extensions may be closing
      }
    }
  }

  private detachTabView(tabId: string, view: WebContentsView): void {
    const ownerId = this.tabOwner.get(tabId)
    if (ownerId !== undefined) {
      const owner = getWindowById(ownerId)
      if (owner) {
        try {
          owner.contentView.removeChildView(view)
        } catch {
          // ignore
        }
      }
    }
    this.tabOwner.delete(tabId)
  }

  private knownTabViews(): Set<WebContentsView> {
    const views = new Set<WebContentsView>()
    for (const entry of this.runtimes.values()) {
      if (entry.view) {
        views.add(entry.view)
      }
    }
    for (const view of this.spareViews.values()) {
      views.add(view)
    }
    return views
  }

  private restack(baseView: WebContentsView | null): void {
    const window = getMainWindow()
    if (!window || window.isDestroyed()) {
      return
    }
    try {
      const contentView = window.contentView
      const children = [...(contentView.children as Electron.View[])]
      const tabViews = this.knownTabViews()
      const overlay = this.previewOverlayByWindow.get(getCurrentWindowId()) ?? null
      const activePreviewId = this.getActivePreviewId()
      const previewView = activePreviewId ? this.runtimes.get(activePreviewId)?.view ?? null : null
      const overlayVisible = Boolean(overlay && !this.isWebContentsDestroyed(overlay.webContents) && overlay.getVisible())
      const previewVisible = Boolean(
        previewView &&
          previewView !== baseView &&
          !this.isWebContentsDestroyed(previewView.webContents) &&
          previewView.getVisible()
      )
      const others: Electron.View[] = []
      for (const child of children) {
        if (tabViews.has(child as WebContentsView) || child === overlay) {
          continue
        }
        try {
          if (child.getVisible()) {
            others.push(child)
          }
        } catch {
          // ignore
        }
      }
      const order: Electron.View[] = []
      if (baseView && !this.isWebContentsDestroyed(baseView.webContents)) {
        order.push(baseView)
      }
      if (overlayVisible && overlay) {
        order.push(overlay)
      }
      if (previewVisible && previewView) {
        order.push(previewView)
      }
      order.push(...others)
      const indices = order.map((view) => children.indexOf(view))
      let stacked = indices.every((index) => index >= 0)
      if (stacked) {
        for (let index = 1; index < indices.length; index += 1) {
          if (indices[index] <= indices[index - 1]) {
            stacked = false
            break
          }
        }
      }
      if (stacked && baseView) {
        const baseIndex = children.indexOf(baseView)
        for (let index = baseIndex + 1; index < children.length; index += 1) {
          const child = children[index]
          if (child === previewView || child === overlay) {
            continue
          }
          if (!tabViews.has(child as WebContentsView)) {
            continue
          }
          try {
            if (child.getVisible()) {
              stacked = false
              break
            }
          } catch {
            // ignore
          }
        }
      }
      if (stacked) {
        return
      }
      for (const view of order) {
        contentView.addChildView(view)
      }
    } catch {
      // z-order is an optimization
    }
  }

  private raiseTabView(view: WebContentsView): void {
    this.restack(view)
  }

  private syncPreviewViews(): void {
    const layout = this.ctx.layout.compute()
    const activePreviewId = this.getActivePreviewId()
    for (const [parentTabId, previewId] of this.previewByParent) {
      const entry = this.runtimes.get(previewId)
      if (!entry || !entry.view) {
        continue
      }
      if ((this.tabOwner.get(previewId) ?? getCurrentWindowId()) !== getCurrentWindowId()) {
        continue
      }
      const visible = previewId === activePreviewId && parentTabId === this.activeTabId && !entry.crashed && pageViewVisible(entry.pageLoad)
      if (visible) {
        const bounds = layout.htmlFullScreen ? layout.tab : previewCardRect(layout.tab)
        const radius = layout.htmlFullScreen ? 0 : PREVIEW_CORNER_RADIUS
        this.setViewBounds(entry, bounds, radius)
        if (!entry.view.getVisible()) {
          entry.view.setVisible(true)
        }
      } else if (entry.view.getVisible()) {
        entry.view.setVisible(false)
      }
    }
  }

  private focusPreview(previewId: string): void {
    const baseView = this.activeTabId ? this.runtimes.get(this.activeTabId)?.view ?? null : null
    this.restack(baseView)
    setImmediate(() => {
      if (this.getActivePreviewId() !== previewId) {
        return
      }
      const wc = this.getWebContents(previewId)
      if (!wc || this.isWebContentsDestroyed(wc)) {
        return
      }
      try {
        wc.focus()
      } catch {
        // ignore
      }
      this.hooks?.onTabSelected(previewId, wc)
    })
  }

  private announceActiveTab(): void {
    setImmediate(() => {
      const tabId = this.getActiveTabId()
      const webContents = this.getActiveWebContents()
      if (!tabId || !webContents || this.isWebContentsDestroyed(webContents)) {
        return
      }
      this.hooks?.onTabSelected(tabId, webContents)
    })
  }

  private focusBaseContent(): void {
    const wc = this.activeTabId ? this.getWebContents(this.activeTabId) : null
    if (wc && !this.isWebContentsDestroyed(wc)) {
      try {
        wc.focus()
      } catch {
        // ignore
      }
      return
    }
    const baseView = this.activeTabId ? this.runtimes.get(this.activeTabId)?.view ?? null : null
    this.restack(baseView)
  }

  private createPreviewRecord(parentTabId: string, url: string, profileId: string): string | null {
    const parent = this.getRecord(parentTabId)
    if (!parent || parent.previewOf) {
      return null
    }
    if (!isWebUrl(url)) {
      return null
    }
    const previewId = newId('tb')
    this.addRecord(previewId, profileId, url, parentTabId)
    this.previewByParent.set(parentTabId, previewId)
    return previewId
  }

  private watchPreviewWebContents(previewId: string, webContents: WebContents): void {
    const session = webContents.session
    const onDownload = (_event: Electron.Event, _item: Electron.DownloadItem, source: WebContents): void => {
      if (source !== webContents) {
        return
      }
      const record = this.getRecord(previewId)
      if (!record || !record.previewOf) {
        return
      }
      const currentUrl = webContents.getURL()
      if (!currentUrl || currentUrl === 'about:blank') {
        this.closePreview(previewId, { remember: false, focus: true })
      }
    }
    session.on('will-download', this.boundForTab(previewId, onDownload))
    webContents.once(
      'destroyed',
      () => {
        session.removeListener('will-download', onDownload)
      }
    )
  }

  private finishOpenPreview(previewId: string, parentTabId: string): void {
    this.syncPreviewViews()
    this.restack(this.activeTabId ? this.runtimes.get(this.activeTabId)?.view ?? null : null)
    this.ctx.events.emit('link-preview.changed', { previewTabId: previewId, parentTabId })
    this.ctx.ui.notify()
    this.focusPreview(previewId)
  }

  openPreview(
    parentTabId: string,
    url: string,
    options?: {
      view?: WebContentsView
      guest?: WebContents | null
      details?: Electron.HandlerDetails
      profileId?: string | null
    }
  ): string | null {
    const parent = this.getRecord(parentTabId)
    if (!parent || parent.previewOf || !isWebUrl(url) || parentTabId === this.dockedTabId) {
      return null
    }
    const profileId = options?.profileId ?? parent.profileId
    const existing = this.getPreviewIdForParent(parentTabId)
    if (existing) {
      const existingRecord = this.getRecord(existing)
      if (existingRecord?.profileId === profileId) {
        if (existingRecord.url !== url) {
          this.openUrl(existing, url)
        }
        this.finishOpenPreview(existing, parentTabId)
        return existing
      }
      this.closePreview(existing, { remember: false, focus: false })
    }
    const previewId = this.createPreviewRecord(parentTabId, url, profileId)
    if (!previewId) {
      return null
    }
    const details = options?.details
    if (options?.view) {
      this.inheritSiteExemptions(parentTabId, previewId)
      this.exemptSite(previewId, url)
      this.adoptView(previewId, options.view, !options.guest)
      if (!options.guest) {
        const loadOptions: Electron.LoadURLOptions = {}
        if (details?.referrer) {
          loadOptions.httpReferrer = details.referrer
        }
        if (details?.postBody) {
          loadOptions.postData = details.postBody.data
          loadOptions.extraHeaders = `Content-Type: ${details.postBody.contentType}`
        }
        void options.view.webContents.loadURL(url, loadOptions).catch(() => undefined)
      }
      const previewContents = options.view.webContents
      this.watchPreviewWebContents(previewId, previewContents)
      if (options.guest) {
        const guest = options.guest
        setImmediate(() => {
          this.recoverPopupGuest(previewId, guest, details as Electron.HandlerDetails)
        })
      }
    } else {
      const entry = this.ensureView(previewId)
      if (entry?.view) {
        this.watchPreviewWebContents(previewId, entry.view.webContents)
      }
    }
    this.finishOpenPreview(previewId, parentTabId)
    return previewId
  }

  closePreview(previewId: string, options?: { remember?: boolean; focus?: boolean }): boolean {
    const record = this.getRecord(previewId)
    if (!record || !record.previewOf) {
      return false
    }
    if (isHtmlFullScreen()) {
      setHtmlFullScreen(false)
    }
    const parentTabId = record.previewOf
    const snapshot = { ...record }
    if (this.previewByParent.get(parentTabId) === previewId) {
      this.previewByParent.delete(parentTabId)
    }
    this.deleteTabRecord(previewId)
    this.ctx.events.emit('link-preview.closed', {
      previewTabId: previewId,
      parentTabId,
      remember: options?.remember === true,
      record: snapshot
    })
    if (options?.focus !== false) {
      this.focusBaseContent()
    }
    this.syncPreviewViews()
    this.restack(this.activeTabId ? this.runtimes.get(this.activeTabId)?.view ?? null : null)
    this.announceActiveTab()
    this.ctx.ui.notify()
    return true
  }

  promotePreview(previewId: string): string | null {
    const record = this.getRecord(previewId)
    if (!record || !record.previewOf) {
      return null
    }
    const parentTabId = record.previewOf
    if (this.previewByParent.get(parentTabId) === previewId) {
      this.previewByParent.delete(parentTabId)
    }
    this.updateRecord(previewId, (draft) => {
      delete draft.previewOf
    })
    this.ctx.events.emit('link-preview.changed', { previewTabId: previewId, parentTabId, promoted: true })
    this.syncPreviewViews()
    this.restack(this.activeTabId ? this.runtimes.get(this.activeTabId)?.view ?? null : null)
    this.announceActiveTab()
    this.ctx.ui.notify()
    return previewId
  }

  reopenPreviewView(tabId: string): void {
    const record = this.getRecord(tabId)
    if (!record || !record.previewOf) {
      return
    }
    this.ensureView(tabId)
    const entry = this.runtimes.get(tabId)
    if (entry?.view) {
      this.watchPreviewWebContents(tabId, entry.view.webContents)
    }
    this.syncPreviewViews()
    this.restack(this.activeTabId ? this.runtimes.get(this.activeTabId)?.view ?? null : null)
    this.ctx.events.emit('link-preview.changed', { previewTabId: tabId, parentTabId: record.previewOf })
    this.ctx.ui.notify()
    if (this.getActivePreviewId() === tabId) {
      this.focusPreview(tabId)
    }
  }

  private trackModifiers(webContents: WebContents, webContentsId: number): void {
    const modifiers = new Set<string>()
    this.heldModifiers.set(webContentsId, modifiers)
    const modifierNames: Record<string, string> = {
      Meta: 'meta',
      Control: 'control',
      Alt: 'alt',
      Shift: 'shift'
    }
    webContents.on('before-input-event', this.bound((_event, input) => {
      if (input.type !== 'keyDown' && input.type !== 'keyUp') {
        return
      }
      const name = modifierNames[input.key]
      if (name) {
        if (input.type === 'keyDown') {
          modifiers.add(name)
        } else {
          modifiers.delete(name)
        }
        return
      }
      if (input.type === 'keyDown') {
        if (input.meta) {
          modifiers.add('meta')
        }
        if (input.control) {
          modifiers.add('control')
        }
        if (input.alt) {
          modifiers.add('alt')
        }
        if (input.shift) {
          modifiers.add('shift')
        }
      }
    }))
    webContents.on('blur', this.bound(() => {
      modifiers.clear()
    }))
    webContents.once('destroyed', () => {
      this.heldModifiers.delete(webContentsId)
    })
  }

  private hasBlockingModifier(tabId: string): boolean {
    const webContentsId = this.runtimes.get(tabId)?.webContentsId
    if (webContentsId === null || webContentsId === undefined) {
      return false
    }
    const modifiers = this.heldModifiers.get(webContentsId)
    if (!modifiers) {
      return false
    }
    return modifiers.has('meta') || modifiers.has('control') || modifiers.has('alt')
  }

  private shouldPreviewWindowOpen(
    tabId: string,
    record: TabsSlice['tabs'][string],
    details: Electron.HandlerDetails
  ): boolean {
    if (record.previewOf || tabId === this.dockedTabId || details.postBody || !isWebUrl(details.url)) {
      return false
    }
    if (details.disposition !== 'new-window' && details.disposition !== 'foreground-tab') {
      return false
    }
    if (this.hasBlockingModifier(tabId)) {
      return false
    }
    return true
  }

  private setViewBounds(
    entry: RuntimeEntry,
    rect: { x: number; y: number; width: number; height: number },
    radius: number
  ): void {
    if (!entry.view) {
      return
    }
    const current = entry.bounds
    const sameBounds = Boolean(
      current &&
      current.x === rect.x &&
      current.y === rect.y &&
      current.width === rect.width &&
      current.height === rect.height
    )
    const sameRadius = entry.radius === radius
    if (sameBounds && sameRadius) {
      return
    }
    const firstRadius = entry.radius === null
    entry.bounds = { ...rect }
    entry.radius = radius
    try {
      if (!sameBounds) {
        entry.view.setBounds(rect)
      }
      if (!sameRadius && !(firstRadius && radius === 0)) {
        entry.view.setBorderRadius(radius)
      }
    } catch {
      // view may be closing
    }
  }

  private clearWarm(tabId: string): void {
    const timer = this.warmTimers.get(tabId)
    if (timer) {
      clearTimeout(timer)
      this.warmTimers.delete(tabId)
    }
    if (this.warmOrder.includes(tabId)) {
      this.warmOrder = this.warmOrder.filter((id) => id !== tabId)
    }
  }

  private hideWarmTab(tabId: string): void {
    if (this.activeTabId === tabId || this.dockedTabId === tabId) {
      return
    }
    if (this.getWindowIdShowingTab(tabId) !== null) {
      return
    }
    const entry = this.runtimes.get(tabId)
    if (!entry || !entry.view) {
      return
    }
    try {
      if (entry.view.getVisible()) {
        entry.view.setVisible(false)
      }
    } catch {
      // view may be closing
    }
  }

  private markWarm(tabId: string): void {
    const entry = this.runtimes.get(tabId)
    if (!entry || !entry.view || entry.audible) {
      this.clearWarm(tabId)
      this.hideWarmTab(tabId)
      return
    }
    const existing = this.warmTimers.get(tabId)
    if (existing) {
      clearTimeout(existing)
    }
    this.warmOrder = [tabId, ...this.warmOrder.filter((id) => id !== tabId)]
    while (this.warmOrder.length > this.warmKeep) {
      const evicted = this.warmOrder.pop()
      if (evicted) {
        this.clearWarm(evicted)
        this.hideWarmTab(evicted)
      }
    }
    const timer = setTimeout(() => {
      this.warmTimers.delete(tabId)
      this.warmOrder = this.warmOrder.filter((id) => id !== tabId)
      this.hideWarmTab(tabId)
    }, this.warmGraceMs)
    this.warmTimers.set(tabId, timer)
  }

  isInternalRemoval(webContentsId: number): boolean {
    return this.internalRemovalIds.has(webContentsId)
  }

  isBackgroundAdoption(tabId: string): boolean {
    return this.backgroundAdoptions.has(tabId)
  }

  private isWebContentsDestroyed(webContents: WebContents | null | undefined): boolean {
    if (!webContents) {
      return true
    }
    try {
      return webContents.isDestroyed()
    } catch {
      return true
    }
  }

  private callTabRemovedHook(tabId: string, webContents: WebContents, webContentsId: number): void {
    if (this.isWebContentsDestroyed(webContents)) {
      return
    }
    this.internalRemovalIds.add(webContentsId)
    try {
      this.hooks?.onTabRemoved(tabId, webContents)
    } catch (error) {
      console.error('[pola] tab removal hook failed', error)
    } finally {
      this.internalRemovalIds.delete(webContentsId)
    }
  }

  readonly windowId: number
  private destroying = false

  constructor(
    ctx: FeatureContext,
    tabsHandle: { get(): TabsSlice; update(mutate: (draft: TabsSlice) => void): void },
    windowId: number = getCurrentWindowId()
  ) {
    this.ctx = ctx
    this.tabsHandle = tabsHandle
    this.windowId = windowId
    this.attachWindow(windowId)
  }

  start(): void {
    // window-scoped events are dispatched from the tabs feature
  }

  private bound<T extends (...args: never[]) => unknown>(fn: T): T {
    return ((...args: Parameters<T>) => runWithWindowContext(this.fallbackWindowId(), () => fn(...args))) as T
  }

  private boundForTab<T extends (...args: never[]) => unknown>(tabId: string, fn: T): T {
    return ((...args: Parameters<T>) => runWithWindowContext(this.getOwnerWindowId(tabId), () => fn(...args))) as T
  }

  prepareClose(): void {
    if (this.destroying) {
      return
    }
    this.destroying = true
    this.cancelSwitchReveal()
    for (const bar of this.loadingBars.values()) {
      bar.destroy()
    }
    this.loadingBars.clear()
    this.attachedWindows.clear()
    this.releaseSpareViews()
    for (const [tabId, entry] of [...this.runtimes]) {
      this.clearBarTimers(entry)
      const view = entry.view
      if (view) {
        this.detachTabView(tabId, view)
        try {
          if (!this.isWebContentsDestroyed(view.webContents)) {
            view.webContents.close()
          }
        } catch {
          // ignore
        }
      }
    }
    this.runtimes.clear()
    this.tabByWebContentsId.clear()
    this.tabOwner.clear()
    this.previewByParent.clear()
    this.previewOverlayByWindow.clear()
    this.activeTabByWindow.clear()
    this.dockedByWindow.clear()
  }

  setHooks(hooks: TabHooks): void {
    this.hooks = hooks
  }

  setPopupTabHandler(handler: PopupTabHandler): void {
    this.popupHandler = handler
  }

  setOpenUrlHandler(handler: OpenUrlHandler): void {
    this.openUrlHandler = handler
  }

  setFaviconCacheProvider(provider: FaviconCacheProvider): void {
    this.faviconCacheProvider = provider
  }

  setPreviewOverlayView(view: WebContentsView | null): void {
    this.previewOverlayByWindow.set(getCurrentWindowId(), view)
  }

  addPageContextMenuHook(hook: PageContextMenuHook): void {
    this.pageContextMenuHooks.push(hook)
  }

  getPreviewIdForParent(parentTabId: string): string | null {
    const previewId = this.previewByParent.get(parentTabId)
    if (!previewId) {
      return null
    }
    if (!this.getRecord(previewId)) {
      this.previewByParent.delete(parentTabId)
      return null
    }
    return previewId
  }

  getPreviewParentId(previewTabId: string): string | null {
    const record = this.getRecord(previewTabId)
    if (record && record.previewOf) {
      return record.previewOf
    }
    for (const [parentTabId, previewId] of this.previewByParent) {
      if (previewId === previewTabId) {
        return parentTabId
      }
    }
    return null
  }

  isPreviewTab(tabId: string): boolean {
    return Boolean(this.getRecord(tabId)?.previewOf)
  }

  getActivePreviewId(): string | null {
    if (!this.activeTabId) {
      return null
    }
    return this.getPreviewIdForParent(this.activeTabId)
  }

  getActivePreviewParentId(): string | null {
    return this.getActivePreviewId() ? this.activeTabId : null
  }

  refreshPreviewOrder(): void {
    const baseView = this.activeTabId ? this.runtimes.get(this.activeTabId)?.view ?? null : null
    this.restack(baseView)
  }

  getRecord(tabId: string) {
    return this.tabsHandle.get().tabs[tabId]
  }

  addRecord(tabId: string, profileId: string, url: string, previewOf?: string) {
    const resolvedProfile = resolveProfileId(profileId)
    const record = createTabRecord(tabId, resolvedProfile, url)
    if (previewOf) {
      record.previewOf = previewOf
    }
    this.tabsHandle.update((draft) => {
      draft.tabs[tabId] = record
    })
    this.runtimes.set(tabId, this.createRuntimeEntry())
    return record
  }

  addRecords(
    items: {
      tabId: string
      profileId: string
      url: string
      title: string
      favicon: string
      pinnedUrl: string
      lastActiveAt: number
    }[]
  ): void {
    if (items.length === 0) {
      return
    }
    this.tabsHandle.update((draft) => {
      for (const item of items) {
        const resolvedProfile = resolveProfileId(item.profileId)
        const record = createTabRecord(item.tabId, resolvedProfile, item.url)
        record.title = item.title
        record.favicon = item.favicon
        record.pinnedUrl = item.pinnedUrl
        let pinnedFavicon = ''
        if (item.pinnedUrl && item.pinnedUrl === item.url) {
          pinnedFavicon = item.favicon
        }
        record.pinnedFavicon = pinnedFavicon
        record.lastActiveAt = item.lastActiveAt
        draft.tabs[item.tabId] = record
        this.runtimes.set(item.tabId, this.createRuntimeEntry())
      }
    })
  }

  updateRecord(tabId: string, mutate: (record: TabsSlice['tabs'][string]) => void): void {
    if (!this.tabsHandle.get().tabs[tabId]) {
      return
    }
    this.tabsHandle.update((draft) => {
      const record = draft.tabs[tabId]
      if (record) {
        mutate(record)
      }
    })
  }

  private createRuntimeEntry(): RuntimeEntry {
    return {
      ...EMPTY_RUNTIME,
      view: null,
      webContentsId: null,
      faviconGeneration: 0,
      faviconFoundGeneration: -1,
      faviconBaseUntil: 0,
      faviconRunning: null,
      faviconQueued: false,
      faviconQueuedFinal: false,
      faviconQueuedForce: false,
      faviconQueuedChanged: false,
      liveFavicon: '',
      pendingNav: null,
      restoring: false,
      initialLoadPending: false,
      beforeNavigation: null,
      lastNavIndex: null,
      lastNavUrl: null,
      bounds: null,
      radius: null,
      faviconUrls: [],
      faviconPreviousUrls: [],
      faviconCache: new Map(),
      pageLoad: createPageLoadState(),
      barShown: false,
      barShowTimer: null,
      barHideTimer: null
    }
  }

  private runtime(tabId: string): RuntimeEntry {
    let entry = this.runtimes.get(tabId)
    if (!entry) {
      entry = this.createRuntimeEntry()
      this.runtimes.set(tabId, entry)
    }
    return entry
  }

  getRuntime(tabId: string): TabRuntime {
    const entry = this.runtimes.get(tabId)
    if (!entry) {
      return { ...EMPTY_RUNTIME }
    }
    const loaded = entry.view !== null && !entry.crashed
    const error = entry.pageLoad.status === 'error' ? {
      code: entry.pageLoad.errorCode ?? 0,
      description: entry.pageLoad.errorDescription,
      url: entry.pageLoad.url
    } : null
    return {
      loaded,
      loading: entry.loading,
      navigating: pageNavigating(entry.pageLoad),
      navigationStartedAt: entry.pageLoad.startedAt,
      navigationEndedAt: entry.pageLoad.endedAt,
      interrupted: entry.pageLoad.status === 'interrupted',
      error,
      canGoBack: entry.canGoBack,
      canGoForward: entry.canGoForward,
      audible: entry.audible,
      crashed: entry.crashed,
      faviconPending: entry.faviconPending,
      liveFavicon: entry.liveFavicon
    }
  }

  getActiveTabId(): string | null {
    return this.getActivePreviewId() ?? this.activeTabId
  }

  getDockedTabId(): string | null {
    return this.dockedTabId
  }

  refreshNavigationState(tabId: string): void {
    const webContents = this.getWebContents(tabId)
    if (!webContents || this.isWebContentsDestroyed(webContents)) {
      return
    }
    const entry = this.runtime(tabId)
    const nav = this.navigationState(webContents)
    entry.canGoBack = nav.canBack
    entry.canGoForward = nav.canForward
    this.ctx.ui.notify()
  }

  refreshVisibleViews(): void {
    const layout = this.ctx.layout.compute()
    if (this.activeTabId) {
      const activeEntry = this.runtimes.get(this.activeTabId)
      const view = activeEntry?.view
      if (view && !this.isWebContentsDestroyed(view.webContents)) {
        if (!activeEntry || !pageViewVisible(activeEntry.pageLoad)) {
          if (view.getVisible()) {
            view.setVisible(false)
          }
        } else {
          if (!view.getVisible()) {
            view.setVisible(true)
          }
          if (process.platform === 'darwin' && layout.tab.width > 1) {
            activeEntry.bounds = null
            view.setBounds({ ...layout.tab, width: layout.tab.width - 1 })
          }
          this.setViewBounds(activeEntry, layout.tab, layout.contentRadius)
          try {
            view.webContents.invalidate()
          } catch {
            // The view may be closing.
          }
        }
      }
    }
    this.syncPreviewViews()
    this.restack(this.activeTabId ? this.runtimes.get(this.activeTabId)?.view ?? null : null)
    if (this.dockedTabId && this.dockedTabId !== this.activeTabId) {
      const dockedEntry = this.runtimes.get(this.dockedTabId)
      const view = dockedEntry?.view
      if (view && !this.isWebContentsDestroyed(view.webContents) && layout.panelView) {
        if (dockedEntry && pageViewVisible(dockedEntry.pageLoad)) {
          if (!view.getVisible()) {
            view.setVisible(true)
          }
          this.setViewBounds(dockedEntry, layout.panelView, layout.contentRadius)
          try {
            view.webContents.invalidate()
          } catch {
            // The view may be closing.
          }
        } else if (view.getVisible()) {
          view.setVisible(false)
        }
      }
    }
    this.syncLoadingBar()
  }

  dockTab(tabId: string): boolean {
    const record = this.getRecord(tabId)
    if (!record) {
      return false
    }
    const layout = this.ctx.layout.compute()
    if (layout.targetRightWidth <= 0) {
      return false
    }
    const entry = this.ensureView(tabId)
    if (!entry || !entry.view) {
      return false
    }
    this.clearDocked(tabId)
    const window = getMainWindow()
    if (window && !window.isDestroyed()) {
      this.attachTabView(tabId, entry.view, window)
    }
    const previousId = this.dockedTabId
    if (previousId && previousId !== tabId && previousId !== this.activeTabId) {
      const previous = this.runtimes.get(previousId)
      if (previous && previous.view) {
        previous.view.setVisible(false)
      }
    }
    this.dockedTabId = tabId
    this.clearWarm(tabId)
    if (layout.panelView) {
      this.setViewBounds(entry, layout.panelView, layout.contentRadius)
      if (pageViewVisible(entry.pageLoad)) {
        if (!entry.view.getVisible()) {
          entry.view.setVisible(true)
        }
      } else if (entry.view.getVisible()) {
        entry.view.setVisible(false)
      }
    } else if (entry.view.getVisible()) {
      entry.view.setVisible(false)
    }
    this.ctx.events.emit('tab.docked', { tabId })
    this.ctx.ui.notify()
    return true
  }

  undockTab(): void {
    const tabId = this.dockedTabId
    if (!tabId) {
      return
    }
    const entry = this.runtimes.get(tabId)
    if (entry && entry.view && this.activeTabId !== tabId && entry.view.getVisible()) {
      entry.view.setVisible(false)
    }
    this.dockedTabId = null
    this.ctx.events.emit('tab.undocked', { tabId })
    this.ctx.ui.notify()
  }

  getWebContents(tabId: string): WebContents | null {
    const entry = this.runtimes.get(tabId)
    if (!entry || !entry.view) {
      return null
    }
    return entry.view.webContents
  }

  getActiveWebContents(): WebContents | null {
    const tabId = this.getActiveTabId()
    if (!tabId) {
      return null
    }
    return this.getWebContents(tabId)
  }

  getTabView(tabId: string): TabView | null {
    const record = this.getRecord(tabId)
    if (!record) {
      return null
    }
    return {
      record,
      runtime: this.getRuntime(tabId),
      placement: null
    }
  }

  openUrl(tabId: string, url: string): void {
    const record = this.getRecord(tabId)
    if (!record) {
      return
    }
    this.exemptSite(tabId, url)
    const entry = this.runtime(tabId)
    entry.faviconGeneration += 1
    entry.faviconPending = true
    entry.liveFavicon = ''
    entry.faviconUrls = []
    entry.faviconPreviousUrls = []
    entry.faviconBaseUntil = Date.now() + FAVICON_BASE_WINDOW_MS
    entry.pendingNav = null
    entry.restoring = false
    entry.lastNavIndex = null
    entry.lastNavUrl = null
    this.updateRecord(tabId, (draft) => {
      draft.url = url
      draft.history = null
      draft.title = ''
      draft.favicon = ''
    })
    this.ctx.ui.notify()
    if (entry.view) {
      entry.crashed = false
      // A pending first load reads the record, which already has the new URL.
      if (!entry.initialLoadPending) {
        void entry.view.webContents.loadURL(url).catch(() => undefined)
      }
      return
    }
    this.ensureView(tabId)
  }

  activateTab(tabId: string): void {
    this.applyActiveTab(tabId)
  }

  prepareTab(tabId: string): boolean {
    const record = this.getRecord(tabId)
    if (!record) {
      return false
    }
    const entry = this.runtimes.get(tabId)
    if (entry?.view) {
      return false
    }
    return this.ensureView(tabId) !== null
  }

  preconnectTab(tabId: string): boolean {
    const record = this.getRecord(tabId)
    if (!record) {
      return false
    }
    if (!isWebUrl(record.url)) {
      return false
    }
    const entry = this.runtimes.get(tabId)
    if (entry?.view) {
      return false
    }
    getSession(record.profileId).preconnect({ url: record.url, numSockets: 1 })
    return true
  }

  private cancelSwitchReveal(): void {
    if (this.switchRevealTimer !== null) {
      clearTimeout(this.switchRevealTimer)
      this.switchRevealTimer = null
    }
  }

  private scheduleSwitchReveal(tabId: string, entry: RuntimeEntry): void {
    this.cancelSwitchReveal()
    if (pageViewVisible(entry.pageLoad)) {
      return
    }
    this.switchRevealTimer = setTimeout(
      this.boundForTab(tabId, () => {
        this.switchRevealTimer = null
        if (this.activeTabId !== tabId || this.runtimes.get(tabId) !== entry) {
          return
        }
        if (pageViewVisible(entry.pageLoad)) {
          return
        }
        this.hideBackgroundTabViews(tabId)
        this.syncLoadingBar()
      }),
      LOADING_BAR_DELAY_MS
    )
  }

  private hideBackgroundTabViews(activeTabId: string): void {
    const windowId = getCurrentWindowId()
    const previewId = this.getActivePreviewId()
    for (const [tabId, entry] of this.runtimes) {
      if (tabId === activeTabId || tabId === this.dockedTabId || tabId === previewId) {
        continue
      }
      if (this.tabOwner.get(tabId) !== windowId) {
        continue
      }
      const view = entry.view
      if (!view || this.isWebContentsDestroyed(view.webContents)) {
        continue
      }
      try {
        if (view.getVisible()) {
          view.setVisible(false)
        }
      } catch {}
    }
  }

  applyActiveTab(tabId: string | null): void {
    this.cancelSwitchReveal()
    if (tabId && !this.getRecord(tabId)) {
      tabId = null
    }
    if (tabId) {
      this.clearDocked(tabId)
    }
    const previous = this.activeTabId
    if (previous && previous !== tabId && previous !== this.dockedTabId) {
      if (tabId === null) {
        this.clearWarm(previous)
        this.hideWarmTab(previous)
      } else {
        this.markWarm(previous)
      }
    }
    if (tabId) {
      this.clearWarm(tabId)
    }
    this.activeTabId = tabId
    if (!tabId) {
      this.syncWindowTitle(null)
      this.syncPreviewViews()
      this.syncLoadingBar()
      this.ctx.events.emit('link-preview.changed', { previewTabId: null, parentTabId: null })
      this.ctx.ui.notify()
      this.ctx.events.emit('tab.activated', { tabId: null, windowId: getCurrentWindowId() })
      return
    }
    const entry = this.ensureView(tabId)
    if (!entry) {
      return
    }
    const view = entry.view
    if (!view) {
      return
    }
    const window = getMainWindow()
    if (window && !window.isDestroyed()) {
      this.attachTabView(tabId, view, window)
    }
    const layout = this.ctx.layout.compute()
    this.syncPreviewViews()
    this.restack(view)
    this.setViewBounds(entry, layout.tab, layout.contentRadius)
    if (pageViewVisible(entry.pageLoad)) {
      if (!view.getVisible()) {
        view.setVisible(true)
      }
    } else if (view.getVisible()) {
      view.setVisible(false)
    }
    this.scheduleSwitchReveal(tabId, entry)
    if (pageNavigating(entry.pageLoad) && !entry.barShown) {
      this.scheduleBarShow(tabId, entry)
    }
    this.syncLoadingBar()
    this.syncWindowTitle(tabId)
    this.ctx.ui.notify()
    this.ctx.events.emit('tab.activated', { tabId, windowId: getCurrentWindowId() })
    const activePreviewId = this.getActivePreviewId()
    this.ctx.events.emit('link-preview.changed', {
      previewTabId: activePreviewId,
      parentTabId: activePreviewId ? tabId : null
    })
    setImmediate(() => {
      if (this.runtimes.get(tabId) !== entry) {
        return
      }
      const focusContents = activePreviewId ? this.getWebContents(activePreviewId) : view.webContents
      if (focusContents && !focusContents.isDestroyed()) {
        try {
          focusContents.focus()
        } catch {
          // ignore
        }
      }
      if (activePreviewId && focusContents) {
        this.hooks?.onTabSelected(activePreviewId, focusContents)
      } else {
        this.hooks?.onTabSelected(tabId, view.webContents)
      }
      this.updateRecord(tabId, (draft) => {
        draft.lastActiveAt = Date.now()
      })
    })
  }

  applyBounds(): void {
    const layout = this.ctx.layout.compute()
    const windowId = getCurrentWindowId()
    for (const [tabId, entry] of this.runtimes) {
      if (!entry.view) {
        continue
      }
      if (this.tabOwner.get(tabId) !== windowId) {
        continue
      }
      const record = this.getRecord(tabId)
      if (record && record.previewOf) {
        continue
      }
      if (tabId === this.dockedTabId) {
        if (layout.panelView) {
          this.setViewBounds(entry, layout.panelView, layout.contentRadius)
          if (pageViewVisible(entry.pageLoad)) {
            if (!entry.view.getVisible()) {
              entry.view.setVisible(true)
            }
          } else if (entry.view.getVisible()) {
            entry.view.setVisible(false)
          }
        } else if (entry.view.getVisible()) {
          entry.view.setVisible(false)
        }
        continue
      }
      if (entry.view.getVisible()) {
        this.setViewBounds(entry, layout.tab, layout.contentRadius)
      }
    }
    this.syncPreviewViews()
    this.syncLoadingBar()
  }

  private spareKey(profileId: string): string {
    return `${profileId}@${getCurrentWindowId()}`
  }

  private takeSpareView(profileId: string, profileSession: Electron.Session): WebContentsView | null {
    const key = this.spareKey(profileId)
    const spare = this.spareViews.get(key)
    if (!spare) {
      return null
    }
    this.spareViews.delete(key)
    const timer = this.spareTimers.get(key)
    if (timer) {
      clearTimeout(timer)
      this.spareTimers.delete(key)
    }
    try {
      if (spare.webContents.isDestroyed()) {
        return null
      }
    } catch {
      return null
    }
    try {
      spare.webContents.stop()
    } catch {
      return null
    }
    this.scheduleSpareView(profileId, profileSession)
    return spare
  }

  private scheduleSpareView(profileId: string, profileSession: Electron.Session): void {
    const key = this.spareKey(profileId)
    if (this.spareTimers.has(key)) {
      return
    }
    const windowId = getCurrentWindowId()
    const timer = setTimeout(() => {
      this.spareTimers.delete(key)
      if (getCurrentWindowId() !== windowId) {
        return
      }
      this.ensureSpareView(profileId, profileSession)
    }, 120)
    this.spareTimers.set(key, timer)
  }

  private ensureSpareView(profileId: string, profileSession: Electron.Session): void {
    const key = this.spareKey(profileId)
    const existing = this.spareViews.get(key)
    if (existing) {
      try {
        if (!existing.webContents.isDestroyed()) {
          return
        }
      } catch {
        // fallthrough and recreate
      }
      this.spareViews.delete(key)
    }
    const window = getMainWindow()
    if (!window || window.isDestroyed()) {
      return
    }
    try {
      const view = new WebContentsView({
        webPreferences: {
          session: profileSession,
          preload: tabPreloadPath(),
          additionalArguments: tabArguments(),
          contextIsolation: true,
          sandbox: true,
          nodeIntegration: false,
          nodeIntegrationInSubFrames: true,
          spellcheck: true
        }
      })
      window.contentView.addChildView(view, 0)
      view.setVisible(false)
      void view.webContents.loadURL('about:blank').catch(() => undefined)
      this.spareViews.set(key, view)
    } catch {
      // spare view is an optimization only
    }
  }

  private releaseSpareViews(windowId?: number): void {
    for (const [key, timer] of [...this.spareTimers]) {
      if (windowId === undefined || key.endsWith(`@${windowId}`)) {
        clearTimeout(timer)
        this.spareTimers.delete(key)
      }
    }
    for (const [key, view] of [...this.spareViews]) {
      if (windowId !== undefined && !key.endsWith(`@${windowId}`)) {
        continue
      }
      this.spareViews.delete(key)
      try {
        if (!view.webContents.isDestroyed()) {
          view.webContents.close()
        }
      } catch {
        // ignore
      }
    }
  }

  ensureView(tabId: string): RuntimeEntry | null {
    const record = this.getRecord(tabId)
    if (!record) {
      return null
    }
    const entry = this.runtime(tabId)
    if (entry.view) {
      return entry
    }
    const window = getMainWindow()
    if (!window || window.isDestroyed()) {
      return null
    }
    const profileSession = getSession(record.profileId)
    const privateTab = isPrivateProfileId(record.profileId)
    let spare: WebContentsView | null = null
    if (!privateTab) {
      spare = this.takeSpareView(record.profileId, profileSession)
    }
    const view =
      spare ??
      new WebContentsView({
        webPreferences: {
          session: profileSession,
          preload: tabPreloadPath(),
          additionalArguments: tabArguments(),
          contextIsolation: true,
          sandbox: true,
          nodeIntegration: false,
          nodeIntegrationInSubFrames: true,
          spellcheck: true
        }
      })
    entry.view = view
    entry.bounds = null
    entry.radius = null
    entry.crashed = false
    this.attachWebContents(tabId, view)
    this.attachTabView(tabId, view, window)
    view.setVisible(false)
    view.webContents.setAudioMuted(this.isMuted(tabId))
    const restoring = Boolean(record.history && record.history.entries.length > 0) || record.lastActiveAt < this.startedAt
    entry.restoring = restoring
    const begin = () => {
      if (entry.view !== view || view.webContents.isDestroyed()) {
        return
      }
      entry.initialLoadPending = false
      const current = this.getRecord(tabId)
      if (current) {
        this.loadInitial(tabId, view.webContents, current.history, current.url, entry.restoring)
      }
    }
    if (!spare && !privateTab && Object.keys(this.tabsHandle.get().tabs).length >= 2) {
      this.scheduleSpareView(record.profileId, profileSession)
    }
    const identityReady = isIdentityReady(record.profileId)
    entry.initialLoadPending = !identityReady
    if (identityReady) {
      begin()
    } else {
      void ensureIdentityReady(record.profileId).then(this.boundForTab(tabId, begin))
    }
    return entry
  }

  private isMuted(tabId: string): boolean {
    const mutedMap = this.ctx.store.getEntry('media')?.data as { muted?: Record<string, boolean> } | undefined
    return Boolean(mutedMap?.muted?.[tabId])
  }

  private loadInitial(
    tabId: string,
    webContents: WebContents,
    history: TabsSlice['tabs'][string]['history'],
    url: string,
    restoring: boolean
  ): void {
    this.runtime(tabId).restoring = restoring
    this.exemptSite(tabId, history?.entries[history.index]?.url ?? url)
    const loadRecordUrl = (): void => {
      void webContents.loadURL(url || 'about:blank').catch(() => undefined)
    }
    if (history && history.entries.length > 0) {
      void webContents.navigationHistory.restore({ entries: history.entries, index: history.index }).catch(loadRecordUrl)
      return
    }
    loadRecordUrl()
  }

  adoptView(tabId: string, view: WebContentsView, closeOnMissingWindow = true): void {
    const window = getMainWindow()
    if (!window || window.isDestroyed()) {
      if (closeOnMissingWindow && !this.isWebContentsDestroyed(view.webContents)) {
        view.webContents.close()
      }
      return
    }
    const entry = this.runtime(tabId)
    entry.view = view
    entry.bounds = null
    entry.radius = null
    entry.crashed = false
    entry.initialLoadPending = false
    this.attachTabView(tabId, view, window)
    view.setVisible(false)
    this.attachWebContents(tabId, view)
    if (this.activeTabId === tabId && this.runtimes.get(tabId) === entry) {
      const layout = this.ctx.layout.compute()
      this.setViewBounds(entry, layout.tab, layout.contentRadius)
      view.setVisible(pageViewVisible(entry.pageLoad))
      this.syncLoadingBar()
    }
  }

  private attachWebContents(tabId: string, view: WebContentsView): void {
    const webContents = view.webContents
    const webContentsId = webContents.id
    const entry = this.runtime(tabId)
    if (entry.webContentsId !== null && entry.webContentsId !== webContentsId) {
      this.tabByWebContentsId.delete(entry.webContentsId)
    }
    entry.webContentsId = webContentsId
    this.tabByWebContentsId.set(webContentsId, tabId)
    this.trackModifiers(webContents, webContentsId)
    webContents.once(
      'destroyed',
      this.boundForTab(tabId, () => {
        this.handleWebContentsDestroyed(tabId, entry, webContentsId)
      })
    )
    this.hooks?.onTabCreated(tabId, webContents)
    this.ctx.events.emit('tab.view-created', { tabId, webContents, webContentsId })

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const on = (event: string, listener: (...args: any[]) => void) =>
      webContents.on(event as never, this.boundForTab(tabId, listener))

    on('page-title-updated', (_event: string, title: string) => {
      this.updateRecord(tabId, (draft) => {
        draft.title = title
      })
      const record = this.getRecord(tabId)
      if (this.activeTabId === tabId) {
        this.syncWindowTitle(tabId)
      }
      if (record?.url) {
        this.ctx.events.emit('tab.metadata-updated', {
          tabId,
          profileId: record.profileId,
          url: record.url,
          title,
          isPrivate: isPrivateProfileId(record.profileId)
        })
      }
      this.ctx.ui.notify()
    })

    on('page-favicon-updated', (_event, favicons) => {
      const entry = this.runtime(tabId)
      const urls = Array.isArray(favicons) ? favicons.filter((url): url is string => typeof url === 'string') : []
      entry.faviconPreviousUrls = entry.faviconUrls
      entry.faviconUrls = urls
      void this.refreshFavicon(tabId, { changed: true })
    })

    on('did-start-navigation', (event) => {
      if (!event.isMainFrame || event.isSameDocument) {
        return
      }
      this.exemptSite(tabId, webContents.getURL())
      const entry = this.runtime(tabId)
      const record = this.getRecord(tabId)
      this.beginPageLoad(tabId, event.url)
      entry.beforeNavigation = {
        favicon: record?.favicon ?? '',
        liveFavicon: entry.liveFavicon,
        faviconUrls: entry.faviconUrls
      }
      entry.faviconGeneration += 1
      entry.faviconUrls = []
      entry.faviconPreviousUrls = []
      entry.faviconBaseUntil = Date.now() + FAVICON_BASE_WINDOW_MS
      const hadLiveFavicon = entry.liveFavicon !== ''
      entry.liveFavicon = ''
      if (!record) {
        return
      }
      if (event.url === 'about:blank') {
        entry.faviconPending = false
        this.updateRecord(tabId, (draft) => {
          draft.favicon = ''
        })
        this.ctx.ui.notify()
        return
      }
      if (event.url && event.url !== record.url) {
        entry.faviconPending = true
        this.updateRecord(tabId, (draft) => {
          draft.favicon = ''
        })
        this.ctx.ui.notify()
        return
      }
      if (hadLiveFavicon) {
        this.ctx.ui.notify()
      }
    })

    on('will-navigate', (event) => {
      this.routePageNavigation(tabId, webContents, event)
    })

    on('will-redirect', (event) => {
      if (!this.runtime(tabId).restoring) {
        this.routePageNavigation(tabId, webContents, event)
      }
    })

    on('did-navigate', (_event, url) => {
      const entry = this.runtime(tabId)
      entry.pageLoad = commitPageLoad(entry.pageLoad, url, Date.now())
      this.siteRouting.release(tabId)
      this.onNavigated(tabId, webContents, url)
      this.refreshVisibleViews()
      this.syncLoadingBar()
    })

    on('did-navigate-in-page', (_event, url, isMainFrame) => {
      if (isMainFrame) {
        this.onNavigated(tabId, webContents, url, true)
        void this.refreshFavicon(tabId, { changed: true })
      }
    })

    on('did-finish-load', () => {
      const entry = this.runtime(tabId)
      entry.faviconBaseUntil = Date.now() + FAVICON_BASE_WINDOW_MS
      entry.pageLoad = finishPageLoad(entry.pageLoad, Date.now())
      void this.refreshFavicon(tabId, { finalCall: true })
      this.syncLoadingBar()
      this.ctx.ui.notify()
    })

    on('did-start-loading', () => {
      const entry = this.runtime(tabId)
      entry.loading = true
      this.ctx.ui.notify()
    })

    on('did-stop-loading', () => {
      const entry = this.runtime(tabId)
      entry.loading = false
      const nav = this.navigationState(webContents)
      entry.canGoBack = nav.canBack
      entry.canGoForward = nav.canForward
      const record = this.getRecord(tabId)
      if (record) {
        const liveTitle = webContents.getTitle()
        if (liveTitle && !record.title) {
          this.updateRecord(tabId, (draft) => {
            draft.title = liveTitle
          })
          if (this.activeTabId === tabId) {
            this.syncWindowTitle(tabId)
          }
          this.ctx.events.emit('tab.metadata-updated', {
            tabId,
            profileId: record.profileId,
            url: record.url,
            title: liveTitle,
            isPrivate: isPrivateProfileId(record.profileId)
          })
        }
      }
      if (entry.faviconPending && entry.faviconRunning === null && !entry.faviconQueued) {
        entry.faviconPending = false
      }
      entry.restoring = false
      entry.pageLoad = finishPageLoad(entry.pageLoad, Date.now())
      this.captureHistory(tabId, webContents)
      this.syncLoadingBar()
      this.ctx.ui.notify()
    })

    on('did-fail-load', (_event, errorCode, description, url, isMainFrame) => {
      if (!isMainFrame || errorCode === -3) {
        return
      }
      const entry = this.runtime(tabId)
      entry.faviconPending = false
      entry.pageLoad = failPageLoad(entry.pageLoad, errorCode, description, Date.now())
      this.refreshVisibleViews()
      this.syncLoadingBar()
      this.ctx.ui.notify()
    })

    on('audio-state-changed', (event) => {
      const entry = this.runtime(tabId)
      entry.audible = event.audible
      this.ctx.events.emit('tab.audible-changed', { tabId, audible: event.audible })
      this.ctx.ui.notify()
    })

    on('render-process-gone', () => {
      const entry = this.runtime(tabId)
      entry.crashed = true
      entry.loading = false
      entry.audible = false
      entry.faviconPending = false
      entry.liveFavicon = ''
      entry.pageLoad = crashPageLoad(entry.pageLoad, Date.now())
      this.refreshVisibleViews()
      this.syncLoadingBar()
      this.ctx.events.emit('tab.crashed', { tabId })
      this.ctx.ui.notify()
    })

    on('enter-html-full-screen', () => {
      if (this.dockedTabId === tabId) {
        return
      }
      setHtmlFullScreen(true)
    })

    on('leave-html-full-screen', () => {
      if (this.dockedTabId === tabId) {
        return
      }
      setHtmlFullScreen(false)
    })

    on('context-menu', (_event, params) => {
      this.showPageContextMenu(tabId, webContents, params)
    })

    webContents.setWindowOpenHandler(this.boundForTab(tabId, (details) => this.handleWindowOpen(tabId, details)))
    on('did-create-window', (window) => {
      if (isBackgroundWindows()) {
        presentWindow(window)
      }
    })
  }

  private clearBarTimers(entry: RuntimeEntry): void {
    if (entry.barShowTimer !== null) {
      clearTimeout(entry.barShowTimer)
      entry.barShowTimer = null
    }
    if (entry.barHideTimer !== null) {
      clearTimeout(entry.barHideTimer)
      entry.barHideTimer = null
    }
  }

  private beginPageLoad(tabId: string, url: string): void {
    const entry = this.runtime(tabId)
    entry.pageLoad = startPageLoad(entry.pageLoad, url, Date.now())
    entry.barShown = false
    this.clearBarTimers(entry)
    if (this.activeTabId === tabId && pageNavigating(entry.pageLoad)) {
      this.scheduleBarShow(tabId, entry)
    }
    this.syncLoadingBar()
    this.ctx.ui.notify()
  }

  private scheduleBarShow(tabId: string, entry: RuntimeEntry): void {
    if (entry.barShowTimer !== null || entry.barShown || !pageNavigating(entry.pageLoad)) {
      return
    }
    const delay = Math.max(0, LOADING_BAR_DELAY_MS - (Date.now() - entry.pageLoad.startedAt))
    entry.barShowTimer = setTimeout(
      this.boundForTab(tabId, () => {
        entry.barShowTimer = null
        if (this.runtimes.get(tabId) !== entry) {
          return
        }
        if (this.activeTabId !== tabId) {
          return
        }
        if (!loadingBarShownFor(entry.pageLoad, Date.now())) {
          return
        }
        this.syncLoadingBar()
      }),
      delay
    )
  }

  private loadingBarVisual(): LoadingBarVisualState | null {
    if (this.getActivePreviewId()) {
      return null
    }
    const tabId = this.activeTabId
    if (!tabId) {
      return null
    }
    const entry = this.runtimes.get(tabId)
    const record = this.getRecord(tabId)
    if (!entry || !entry.view || !record) {
      return null
    }
    const now = Date.now()
    if (loadingBarShownFor(entry.pageLoad, now)) {
      entry.barShown = true
    }
    const visual = loadingBarVisualFor(entry.pageLoad, now, entry.barShown)
    if (!visual) {
      return null
    }
    if (visual.phase !== 'finish') {
      entry.barShown = true
    }
    return {
      phase: visual.phase,
      elapsed: visual.elapsed,
      privateTab: isPrivateProfileId(record.profileId)
    }
  }

  private armBarHideTimer(tabId: string, entry: RuntimeEntry): void {
    if (!entry.barShown || entry.pageLoad.endedAt === null || entry.barHideTimer !== null) {
      return
    }
    if (!loadingBarNeedsFinish(entry.pageLoad, Date.now(), entry.barShown)) {
      return
    }
    const remaining = Math.max(0, LOADING_BAR_FINISH_MS - (Date.now() - entry.pageLoad.endedAt))
    entry.barHideTimer = setTimeout(
      this.boundForTab(tabId, () => {
        entry.barHideTimer = null
        if (this.runtimes.get(tabId) !== entry) {
          return
        }
        this.syncLoadingBar()
      }),
      remaining
    )
  }

  private syncLoadingBar(): void {
    const tabId = this.activeTabId
    if (tabId) {
      const entry = this.runtimes.get(tabId)
      if (entry) {
        this.armBarHideTimer(tabId, entry)
      }
    }
    const windowId = getCurrentWindowId()
    const bar = this.loadingBars.get(windowId)
    if (bar) {
      bar.sync()
    }
  }

  private navigationState(webContents: WebContents): { canBack: boolean; canForward: boolean } {
    try {
      const length = webContents.navigationHistory.length()
      const index = webContents.navigationHistory.getActiveIndex()
      return {
        canBack: index > 0,
        canForward: index >= 0 && index < length - 1
      }
    } catch {
      return {
        canBack: webContents.navigationHistory.canGoBack(),
        canForward: webContents.navigationHistory.canGoForward()
      }
    }
  }

  goBack(tabId: string): boolean {
    const webContents = this.getWebContents(tabId)
    if (!webContents) {
      return false
    }
    const nav = this.navigationState(webContents)
    if (!nav.canBack) {
      return false
    }
    const index = webContents.navigationHistory.getActiveIndex()
    this.runtime(tabId).pendingNav = 'history'
    void webContents.navigationHistory.goToIndex(index - 1)
    return true
  }

  goForward(tabId: string): boolean {
    const webContents = this.getWebContents(tabId)
    if (!webContents) {
      return false
    }
    const nav = this.navigationState(webContents)
    if (!nav.canForward) {
      return false
    }
    const index = webContents.navigationHistory.getActiveIndex()
    this.runtime(tabId).pendingNav = 'history'
    void webContents.navigationHistory.goToIndex(index + 1)
    return true
  }

  private onNavigated(tabId: string, webContents: WebContents, url: string, isInPage = false): void {
    const entry = this.runtime(tabId)
    const nav = this.navigationState(webContents)
    entry.canGoBack = nav.canBack
    entry.canGoForward = nav.canForward
    const record = this.getRecord(tabId)
    const profileId = record?.profileId ?? ''
    const title = record?.title ?? ''
    const previousUrl = entry.lastNavUrl ?? ''
    let index = -1
    try {
      index = webContents.navigationHistory.getActiveIndex()
    } catch {
      index = -1
    }
    const pending = entry.pendingNav
    let isReload = pending === 'reload'
    let isBackForward = pending === 'history'
    if (
      !isReload &&
      !isBackForward &&
      entry.lastNavIndex !== null &&
      index >= 0 &&
      index === entry.lastNavIndex &&
      previousUrl === url
    ) {
      isReload = true
    }
    const isRestore = entry.restoring
    entry.pendingNav = null
    entry.faviconBaseUntil = Date.now() + FAVICON_BASE_WINDOW_MS
    if (index >= 0) {
      entry.lastNavIndex = index
    }
    entry.lastNavUrl = url
    if (isRestore) {
      entry.restoring = false
    }
    this.updateRecord(tabId, (draft) => {
      draft.url = url
    })
    this.exemptSite(tabId, url)
    const hashOnly = isInPage && previousUrl !== '' && stripHash(previousUrl) === stripHash(url)
    if (profileId && !hashOnly) {
      const visitTitle = isInPage || previousUrl === url ? title : ''
      this.ctx.events.emit('tab.navigated', {
        tabId,
        profileId,
        url,
        title: visitTitle,
        isInPage,
        isRestore,
        isReload,
        isBackForward,
        isDocked: this.dockedTabId === tabId,
        isPrivate: isPrivateProfileId(profileId)
      })
    }
    this.ctx.ui.notify()
  }

  private captureHistory(tabId: string, webContents: WebContents): void {
    try {
      const rawEntries = webContents.navigationHistory.getAllEntries()
      if (rawEntries.length === 0) {
        return
      }
      const entries = rawEntries.map((entry) => ({
        url: entry.url,
        title: entry.title,
        pageState: entry.pageState
      }))
      const index = webContents.navigationHistory.getActiveIndex()
      const trimmed = trimHistory({ entries, index }, MAX_HISTORY_ENTRIES)
      this.updateRecord(tabId, (draft) => {
        draft.history = trimmed
      })
    } catch {
      return
    }
  }

  private isStaleFaviconGeneration(tabId: string, entry: RuntimeEntry, generation: number): boolean {
    return this.runtimes.get(tabId) !== entry || entry.faviconGeneration !== generation
  }

  private refreshFavicon(tabId: string, options: { finalCall?: boolean; force?: boolean; changed?: boolean } = {}): Promise<void> {
    const entry = this.runtime(tabId)
    entry.faviconQueued = true
    if (options.finalCall) {
      entry.faviconQueuedFinal = true
    }
    if (options.force) {
      entry.faviconQueuedForce = true
    }
    if (options.changed) {
      entry.faviconQueuedChanged = true
    }
    if (entry.faviconRunning) {
      return entry.faviconRunning
    }
    entry.faviconRunning = this.runFaviconQueue(tabId, entry)
    return entry.faviconRunning
  }

  private async runFaviconQueue(tabId: string, entry: RuntimeEntry): Promise<void> {
    try {
      while (entry.faviconQueued && this.runtimes.get(tabId) === entry) {
        const finalCall = entry.faviconQueuedFinal
        const force = entry.faviconQueuedForce
        const changed = entry.faviconQueuedChanged
        entry.faviconQueued = false
        entry.faviconQueuedFinal = false
        entry.faviconQueuedForce = false
        entry.faviconQueuedChanged = false
        await this.refreshFaviconNow(tabId, entry, { finalCall, force, changed })
      }
    } finally {
      entry.faviconRunning = null
    }
  }

  private async refreshFaviconNow(
    tabId: string,
    entry: RuntimeEntry,
    options: { finalCall: boolean; force: boolean; changed: boolean }
  ): Promise<void> {
    const record = this.getRecord(tabId)
    const webContents = this.getWebContents(tabId)
    if (!record || !webContents || webContents.isDestroyed()) {
      if (options.finalCall) {
        entry.faviconPending = false
        this.ctx.ui.notify()
      }
      return
    }
    const committedUrl = webContents.getURL()
    if (!committedUrl || committedUrl === 'about:blank' || committedUrl !== record.url) {
      if (options.finalCall) {
        entry.faviconPending = false
        this.ctx.ui.notify()
      }
      return
    }
    const alreadyFound =
      entry.faviconFoundGeneration === entry.faviconGeneration && record.favicon !== '' && entry.liveFavicon === ''
    if (!options.force && !options.changed && options.finalCall && alreadyFound) {
      entry.faviconPending = false
      this.ctx.ui.notify()
      return
    }
    const generation = entry.faviconGeneration
    let ordered: unknown = null
    try {
      ordered = await webContents.executeJavaScript(FAVICON_LINKS_SCRIPT, false)
    } catch {
      ordered = null
    }
    if (this.isStaleFaviconGeneration(tabId, entry, generation)) {
      return
    }
    const candidates = faviconCandidates({
      declared: entry.faviconUrls,
      ordered,
      previous: entry.faviconPreviousUrls,
      pageUrl: committedUrl
    })
    for (const candidate of candidates) {
      const favicon = await this.loadFavicon(record.profileId, candidate, entry.faviconCache)
      if (this.isStaleFaviconGeneration(tabId, entry, generation)) {
        return
      }
      if (!favicon) {
        continue
      }
      entry.faviconFoundGeneration = generation
      entry.faviconPending = false
      this.showFavicon(tabId, entry, favicon)
      return
    }
    if (!options.finalCall && entry.loading) {
      return
    }
    entry.faviconPending = false
    this.ctx.ui.notify()
  }

  async reloadIcon(tabId: string): Promise<boolean> {
    const record = this.getRecord(tabId)
    if (!record) {
      return false
    }
    if (this.getWebContents(tabId)) {
      const entry = this.runtime(tabId)
      entry.faviconPending = true
      entry.faviconBaseUntil = Date.now() + FAVICON_BASE_WINDOW_MS
      this.ctx.ui.notify()
      await this.refreshFavicon(tabId, { finalCall: true, force: true, changed: true })
      return true
    }
    return this.recoverIcon(tabId, record)
  }

  private async resolveIcon(profileId: string, sourceUrl: string, stale?: () => boolean): Promise<string | null> {
    let favicon: string | null = null
    let cached = ''
    if (!isPrivateProfileId(profileId)) {
      cached = this.faviconCacheProvider?.(profileId, sourceUrl) ?? ''
    }
    if (cached.startsWith('data:image/')) {
      favicon = cached
    }
    if (!favicon) {
      const page = await this.fetchPageIcons(profileId, sourceUrl)
      if (stale?.()) {
        return null
      }
      const pageUrl = page?.pageUrl ?? sourceUrl
      const declared = page?.declared ?? null
      for (const candidate of faviconCandidates({ declared, pageUrl })) {
        favicon = await this.loadFavicon(profileId, candidate)
        if (stale?.()) {
          return null
        }
        if (favicon) {
          break
        }
      }
    }
    return favicon
  }

  private async recoverIcon(tabId: string, record: TabsSlice['tabs'][string]): Promise<boolean> {
    const sourceUrl = firstHttpUrl(record.url, record.pinnedUrl)
    if (!sourceUrl) {
      return false
    }
    const entry = this.runtime(tabId)
    const generation = entry.faviconGeneration
    entry.faviconPending = true
    this.ctx.ui.notify()
    const stale = (): boolean => this.isStaleFaviconGeneration(tabId, entry, generation)
    const favicon = await this.resolveIcon(record.profileId, sourceUrl, stale)
    if (stale()) {
      return false
    }
    entry.faviconPending = false
    if (!favicon) {
      this.ctx.ui.notify()
      return false
    }
    this.applyFavicon(tabId, favicon)
    return true
  }

  async refreshPinnedIcon(tabId: string, url: string): Promise<void> {
    const record = this.getRecord(tabId)
    if (!record) {
      return
    }
    const favicon = await this.resolveIcon(record.profileId, url, () => this.getRecord(tabId)?.pinnedUrl !== url)
    const current = this.getRecord(tabId)
    if (!current || current.pinnedUrl !== url) {
      return
    }
    this.updateRecord(tabId, (draft) => {
      draft.pinnedFavicon = favicon ?? ''
      if (!this.getRuntime(tabId).loaded && draft.url === url && draft.favicon === '') {
        draft.favicon = favicon ?? ''
      }
    })
    this.ctx.ui.notify()
  }

  async recoverTabsIcons(tabIds: string[]): Promise<void> {
    const groups = new Map<string, { profileId: string; sourceUrl: string; tabIds: string[] }>()
    for (const tabId of tabIds) {
      const record = this.getRecord(tabId)
      if (!record || record.favicon !== '') {
        continue
      }
      const sourceUrl = firstHttpUrl(record.url, record.pinnedUrl)
      if (!sourceUrl) {
        continue
      }
      let key = `${record.profileId}:${sourceUrl}`
      try {
        key = `${record.profileId}:${new URL(sourceUrl).origin}`
      } catch {
        key = `${record.profileId}:${sourceUrl}`
      }
      const group = groups.get(key)
      if (group) {
        group.tabIds.push(tabId)
        continue
      }
      groups.set(key, { profileId: record.profileId, sourceUrl, tabIds: [tabId] })
    }
    const queue = Array.from(groups.values())
    const workerCount = Math.min(RECOVER_ICON_CONCURRENCY, queue.length)
    const worker = async (): Promise<void> => {
      while (queue.length > 0) {
        const group = queue.shift()
        if (!group) {
          return
        }
        const favicon = await this.resolveIcon(group.profileId, group.sourceUrl)
        if (!favicon) {
          continue
        }
        for (const tabId of group.tabIds) {
          const record = this.getRecord(tabId)
          if (!record || record.favicon !== '') {
            continue
          }
          this.applyFavicon(tabId, favicon)
        }
      }
    }
    await Promise.all(Array.from({ length: workerCount }, () => worker()))
  }

  private async fetchPageIcons(profileId: string, pageUrl: string): Promise<{ pageUrl: string; declared: string[] } | null> {
    try {
      const profileSession = getSession(profileId)
      const response = await profileSession.fetch(pageUrl, {
        signal: AbortSignal.timeout(FAVICON_FETCH_TIMEOUT_MS),
        headers: { Accept: 'text/html,application/xhtml+xml' }
      })
      if (!response.ok) {
        await response.body?.cancel()
        return null
      }
      const contentType = (response.headers.get('content-type') ?? '').toLowerCase()
      if (contentType && !contentType.includes('html') && !contentType.includes('xml')) {
        await response.body?.cancel()
        return null
      }
      const length = Number(response.headers.get('content-length'))
      if (Number.isFinite(length) && length > FAVICON_PAGE_MAX_CHARS) {
        await response.body?.cancel()
        return null
      }
      const html = (await response.text()).slice(0, FAVICON_PAGE_MAX_CHARS)
      const finalUrl = response.url || pageUrl
      return { pageUrl: finalUrl, declared: declaredIconsFromHtml(html, finalUrl) }
    } catch {
      return null
    }
  }

  private applyFavicon(tabId: string, favicon: string): void {
    this.updateRecord(tabId, (draft) => {
      draft.favicon = favicon
      const samePage = draft.pinnedUrl !== '' && draft.url === draft.pinnedUrl
      const emptyPinnedIconOnSameSite =
        draft.pinnedUrl !== '' && draft.pinnedFavicon === '' && sameOrigin(draft.url, draft.pinnedUrl)
      if (samePage || emptyPinnedIconOnSameSite) {
        draft.pinnedFavicon = favicon
      }
    })
    const updated = this.getRecord(tabId)
    if (updated?.url) {
      this.ctx.events.emit('tab.metadata-updated', {
        tabId,
        profileId: updated.profileId,
        url: updated.url,
        favicon,
        isPrivate: isPrivateProfileId(updated.profileId)
      })
    }
    this.ctx.ui.notify()
  }

  private showFavicon(tabId: string, entry: RuntimeEntry, favicon: string): void {
    const record = this.getRecord(tabId)
    if (!record) {
      return
    }
    const displayed = entry.liveFavicon || record.favicon
    const target = faviconTarget({
      favicon,
      displayed,
      withinBaseWindow: Date.now() <= entry.faviconBaseUntil
    })
    if (target === 'skip') {
      this.ctx.ui.notify()
      return
    }
    if (target === 'live') {
      entry.liveFavicon = favicon
      this.ctx.ui.notify()
      return
    }
    entry.liveFavicon = ''
    if (record.favicon === favicon) {
      this.ctx.ui.notify()
      return
    }
    this.applyFavicon(tabId, favicon)
  }

  private cacheFavicon(cache: Map<string, string> | undefined, url: string, favicon: string): void {
    if (!cache) {
      return
    }
    if (cache.size >= FAVICON_CACHE_SIZE) {
      const oldest = cache.keys().next().value
      if (oldest !== undefined) {
        cache.delete(oldest)
      }
    }
    cache.set(url, favicon)
  }

  private async loadFavicon(profileId: string, url: string, cache?: Map<string, string>): Promise<string | null> {
    if (!url || url === 'data:,' || url === 'data:' || url.startsWith('blob:')) {
      return null
    }
    if (url.startsWith('data:')) {
      if (!url.startsWith('data:image/')) {
        return null
      }
      if (isSvgFaviconUrl(url)) {
        if (url.length > FAVICON_SVG_MAX_CHARS) {
          return null
        }
        return url
      }
      const image = nativeImage.createFromDataURL(url)
      if (image.isEmpty()) {
        return null
      }
      return url
    }
    if (!url.startsWith('http')) {
      return null
    }
    const cached = cache?.get(url)
    if (cached) {
      return cached
    }
    try {
      const profileSession = getSession(profileId)
      const response = await profileSession.fetch(url, { signal: AbortSignal.timeout(FAVICON_FETCH_TIMEOUT_MS) })
      if (!response.ok) {
        await response.body?.cancel()
        return null
      }
      const contentType = (response.headers.get('content-type') ?? '').toLowerCase()
      const svgByType = contentType.includes('image/svg')
      const svgByUrl = !contentType.startsWith('image/') && isSvgFaviconUrl(url)
      if (svgByType || svgByUrl) {
        const svg = Buffer.from(await response.arrayBuffer())
        if (svg.length === 0 || svg.length > FAVICON_SVG_MAX_CHARS) {
          return null
        }
        const data = `data:image/svg+xml;base64,${svg.toString('base64')}`
        this.cacheFavicon(cache, url, data)
        return data
      }
      const buffer = Buffer.from(await response.arrayBuffer())
      if (buffer.length === 0 || buffer.length > 300000) {
        return null
      }
      const image = decodeFavicon(buffer)
      if (!image) {
        return null
      }
      const favicon = image.resize({ width: 32, height: 32 }).toDataURL()
      this.cacheFavicon(cache, url, favicon)
      return favicon
    } catch {
      return null
    }
  }

  private clearDocked(tabId: string): void {
    for (const [windowId, docked] of [...this.dockedByWindow]) {
      if (docked !== tabId) {
        continue
      }
      this.dockedByWindow.set(windowId, null)
      const notify = () => {
        this.ctx.events.emit('tab.undocked', { tabId })
      }
      withWindow(windowId, notify)
    }
  }

  private handleWebContentsDestroyed(tabId: string, entry: RuntimeEntry, webContentsId: number): void {
    if (this.destroying || this.runtimes.get(tabId) !== entry) {
      return
    }
    const record = this.getRecord(tabId)
    if (record?.previewOf) {
      if (this.previewByParent.get(record.previewOf) === tabId) {
        this.previewByParent.delete(record.previewOf)
      }
      if (isHtmlFullScreen()) {
        setHtmlFullScreen(false)
      }
    } else {
      const childPreview = this.getPreviewIdForParent(tabId)
      if (childPreview) {
        this.closePreview(childPreview, { remember: false, focus: false })
      }
    }
    this.clearDocked(tabId)
    const view = entry.view
    if (view) {
      this.detachTabView(tabId, view)
    }
    this.clearWarm(tabId)
    this.runtimes.delete(tabId)
    if (entry.webContentsId === webContentsId) {
      this.tabByWebContentsId.delete(webContentsId)
    }
    entry.view = null
    for (const [windowId, active] of [...this.activeTabByWindow]) {
      if (active === tabId) {
        this.activeTabByWindow.set(windowId, null)
      }
    }
    if (isHtmlFullScreen()) {
      setHtmlFullScreen(false)
    }
    if (isAppQuitting()) {
      return
    }
    this.ctx.events.emit('tab.view-destroyed', { tabId, webContentsId })
    setImmediate(() => {
      if (!this.tabsHandle.get().tabs[tabId]) {
        return
      }
      void this.ctx.commands.execute('tabs.close', { tabId }, { source: 'page' })
    })
  }

  unloadTab(tabId: string, options?: { discardHistory?: boolean }): void {
    const record = this.getRecord(tabId)
    if (record?.previewOf) {
      this.closePreview(tabId, { remember: false, focus: false })
      return
    }
    const childPreview = this.getPreviewIdForParent(tabId)
    if (childPreview) {
      this.closePreview(childPreview, { remember: false, focus: false })
    }
    this.clearDocked(tabId)
    const entry = this.runtimes.get(tabId)
    if (!entry || !entry.view) {
      if (entry) {
        this.runtimes.delete(tabId)
        entry.view = null
      }
      return
    }
    const view = entry.view
    const webContents = view.webContents
    const webContentsId = entry.webContentsId
    const dead = this.isWebContentsDestroyed(webContents)
    if (!dead && !entry.crashed && !entry.initialLoadPending && !options?.discardHistory && webContents) {
      this.captureHistory(tabId, webContents)
    }
    this.detachTabView(tabId, view)
    this.clearWarm(tabId)
    if (!dead && webContents && webContentsId !== null) {
      this.callTabRemovedHook(tabId, webContents, webContentsId)
    }
    this.runtimes.delete(tabId)
    if (webContentsId !== null) {
      this.tabByWebContentsId.delete(webContentsId)
      this.heldModifiers.delete(webContentsId)
      this.ctx.events.emit('tab.view-destroyed', { tabId, webContentsId })
    }
    entry.view = null
    for (const [windowId, active] of [...this.activeTabByWindow]) {
      if (active === tabId) {
        this.activeTabByWindow.set(windowId, null)
      }
    }
    if (!dead && webContents) {
      try {
        webContents.close()
      } catch {
        // Already destroyed.
      }
    }
    if (isHtmlFullScreen()) {
      setHtmlFullScreen(false)
    }
    this.ctx.events.emit('tab.unloaded', { tabId })
    this.ctx.ui.notify()
  }

  destroyView(tabId: string): void {
    this.clearDocked(tabId)
    const entry = this.runtimes.get(tabId)
    if (!entry) {
      return
    }
    const view = entry.view
    if (!view) {
      this.runtimes.delete(tabId)
      return
    }
    let webContents: WebContents | null = null
    try {
      webContents = view.webContents ?? null
    } catch {
      webContents = null
    }
    const webContentsId = entry.webContentsId
    const dead = this.isWebContentsDestroyed(webContents)
    this.detachTabView(tabId, view)
    this.clearWarm(tabId)
    if (!dead && webContents && webContentsId !== null) {
      this.callTabRemovedHook(tabId, webContents, webContentsId)
    }
    this.runtimes.delete(tabId)
    if (webContentsId !== null) {
      this.tabByWebContentsId.delete(webContentsId)
      this.heldModifiers.delete(webContentsId)
      this.ctx.events.emit('tab.view-destroyed', { tabId, webContentsId })
    }
    entry.view = null
    for (const [windowId, active] of [...this.activeTabByWindow]) {
      if (active === tabId) {
        this.activeTabByWindow.set(windowId, null)
      }
    }
    if (!dead && webContents) {
      try {
        webContents.close()
      } catch {
        // Already destroyed.
      }
    }
    if (isHtmlFullScreen()) {
      setHtmlFullScreen(false)
    }
  }

  private deleteTabRecord(tabId: string): void {
    this.destroyView(tabId)
    this.siteRouting.forget(tabId)
    this.tabsHandle.update((draft) => {
      delete draft.tabs[tabId]
    })
    if (Object.keys(this.tabsHandle.get().tabs).length <= 1) {
      this.releaseSpareViews()
    }
  }

  removeRecord(tabId: string): void {
    const record = this.getRecord(tabId)
    if (record?.previewOf) {
      this.closePreview(tabId, { remember: false, focus: false })
      return
    }
    const childPreview = this.getPreviewIdForParent(tabId)
    if (childPreview) {
      this.closePreview(childPreview, { remember: false, focus: false })
    }
    this.deleteTabRecord(tabId)
  }

  reload(tabId: string, ignoreCache: boolean): void {
    const record = this.getRecord(tabId)
    if (!record) {
      return
    }
    const entry = this.runtime(tabId)
    const wc = this.getWebContents(tabId)
    if (!wc || this.isWebContentsDestroyed(wc) || entry.crashed) {
      this.destroyView(tabId)
      this.ensureView(tabId)
      this.ctx.ui.notify()
      return
    }
    entry.pendingNav = 'reload'
    entry.liveFavicon = ''
    entry.faviconBaseUntil = Date.now() + FAVICON_BASE_WINDOW_MS
    if (entry.pageLoad.status === 'error' || entry.pageLoad.status === 'interrupted') {
      void wc.loadURL(record.url || 'about:blank').catch(() => undefined)
      return
    }
    if (ignoreCache) {
      wc.reloadIgnoringCache()
      return
    }
    wc.reload()
  }

  private parsePopupFeatures(features: string): { width: number; height: number } {
    let width = 520
    let height = 640
    const widthMatch = /width=(\d+)/i.exec(features)
    const heightMatch = /height=(\d+)/i.exec(features)
    if (widthMatch) {
      width = Math.max(320, Math.min(1600, Number(widthMatch[1])))
    }
    if (heightMatch) {
      height = Math.max(240, Math.min(1200, Number(heightMatch[1])))
    }
    return { width, height }
  }

  private handleWindowOpen(tabId: string, details: Electron.HandlerDetails): Electron.WindowOpenHandlerResponse {
    const record = this.getRecord(tabId)
    if (!record) {
      return { action: 'deny' }
    }
    const themeId = parseThemeLink(details.url)
    if (themeId) {
      // A pola:// link opened in a new tab or window: honored from the gallery, never left as an empty tab.
      const pageUrl = this.getWebContents(tabId)?.getURL() ?? ''
      if (isThemeGalleryUrl(pageUrl)) {
        void this.ctx.commands.execute('themes.openLink', { id: themeId }, { source: 'system' })
      }
      return { action: 'deny' }
    }
    if (isPopupFeatures(details.features ?? '')) {
      const size = this.parsePopupFeatures(details.features)
      const profileSession = getSession(record.profileId)
      const options: Electron.BrowserWindowConstructorOptions = {
        width: size.width,
        height: size.height,
        show: true,
        minimizable: false,
        maximizable: false,
        ...backgroundWindowOptions(),
        webPreferences: {
          session: profileSession,
          preload: tabPreloadPath(),
          additionalArguments: tabArguments(),
          contextIsolation: true,
          sandbox: true,
          nodeIntegration: false,
          nodeIntegrationInSubFrames: true
        }
      }
      return { action: 'allow', overrideBrowserWindowOptions: options }
    }
    if (!details.postBody) {
      const routedProfileId = this.routeFor(tabId, details.url)
      if (routedProfileId) {
        this.routeWindowOpen(tabId, record, details, routedProfileId)
        return { action: 'deny' }
      }
    }
    if (this.shouldPreviewWindowOpen(tabId, record, details)) {
      const profileSession = getSession(record.profileId)
      return {
        action: 'allow',
        createWindow: (options: Electron.BrowserWindowConstructorOptions) => {
          const guest = (options as unknown as { webContents?: WebContents }).webContents ?? null
          const webPreferences: Electron.WebPreferences = {
            ...(options.webPreferences ?? {}),
            session: profileSession,
            preload: tabPreloadPath(),
            additionalArguments: tabArguments(),
            contextIsolation: true,
            sandbox: true,
            nodeIntegration: false,
            nodeIntegrationInSubFrames: true
          }
          let view: WebContentsView
          if (guest) {
            view = new WebContentsView({ webContents: guest, webPreferences })
          } else {
            view = new WebContentsView({ webPreferences })
          }
          const createdContents = view.webContents
          const previewId = this.openPreview(tabId, details.url, { view, guest, details })
          if (!previewId) {
            if (!guest && !this.isWebContentsDestroyed(createdContents)) {
              createdContents.close()
            }
            return createdContents
          }
          return createdContents
        }
      }
    }
    if (!this.popupHandler) {
      return { action: 'deny' }
    }
    const profileSession = getSession(record.profileId)
    const popupHandler = this.popupHandler
    return {
      action: 'allow',
      createWindow: (options: Electron.BrowserWindowConstructorOptions) => {
        const guest = (options as unknown as { webContents?: WebContents }).webContents ?? null
        const webPreferences: Electron.WebPreferences = {
          ...(options.webPreferences ?? {}),
          session: profileSession,
          preload: tabPreloadPath(),
          additionalArguments: tabArguments(),
          contextIsolation: true,
          sandbox: true,
          nodeIntegration: false,
          nodeIntegrationInSubFrames: true
        }
        let view: WebContentsView
        if (guest) {
          view = new WebContentsView({ webContents: guest, webPreferences })
        } else {
          view = new WebContentsView({ webPreferences })
        }
        const createdView = view
        const createdContents = view.webContents
        let result: PopupTabResult | null = null
        try {
          result = popupHandler({
            url: details.url,
            disposition: details.disposition,
            profileId: record.profileId
          })
        } catch (error) {
          console.warn('[pola] popup tab handler failed', error)
          result = null
        }
        if (!result) {
          console.warn('[pola] popup tab not created')
          if (!guest && !this.isWebContentsDestroyed(createdContents)) {
            createdContents.close()
          }
          return createdContents
        }
        const newTabId = result.tabId
        this.inheritSiteExemptions(tabId, newTabId)
        this.exemptSite(newTabId, details.url)
        const activate = details.disposition !== 'background-tab'
        if (!activate) {
          this.backgroundAdoptions.add(newTabId)
        }
        try {
          this.adoptView(newTabId, createdView, !guest)
        } finally {
          this.backgroundAdoptions.delete(newTabId)
        }
        if (!guest) {
          const entry = this.runtime(newTabId)
          entry.pendingNav = null
          const loadOptions: Electron.LoadURLOptions = {}
          if (details.referrer) {
            loadOptions.httpReferrer = details.referrer
          }
          if (details.postBody) {
            loadOptions.postData = details.postBody.data
            loadOptions.extraHeaders = `Content-Type: ${details.postBody.contentType}`
          }
          void createdContents.loadURL(details.url, loadOptions).catch(() => undefined)
        }
        setImmediate(() => {
          if (guest) {
            this.recoverPopupGuest(newTabId, guest, details)
          }
          if (activate) {
            this.ctx.events.emit('popup.tab-created', { tabId: newTabId, activate: true })
          }
        })
        return createdContents
      }
    }
  }

  private recoverPopupGuest(tabId: string, guest: WebContents, details: Electron.HandlerDetails): void {
    if (this.isWebContentsDestroyed(guest) || this.getWebContents(tabId) !== guest) {
      return
    }
    const entry = this.runtime(tabId)
    const url = details.url
    const httpUrl = url.startsWith('http://') || url.startsWith('https://')
    if (!details.postBody && httpUrl && guest.getURL() === '' && !guest.isLoading()) {
      const loadOptions: Electron.LoadURLOptions = {}
      if (details.referrer) {
        loadOptions.httpReferrer = details.referrer
      }
      void guest.loadURL(url, loadOptions).catch(() => undefined)
    }
    entry.loading = guest.isLoading()
    const nav = this.navigationState(guest)
    entry.canGoBack = nav.canBack
    entry.canGoForward = nav.canForward
    this.ctx.ui.notify()
  }

  routeFor(tabId: string, url: string): string | null {
    const record = this.getRecord(tabId)
    if (!record) {
      return null
    }
    const contents = this.getWebContents(tabId)
    return this.siteRouting.target({
      tabId,
      url,
      currentUrl: contents?.getURL() ?? record.url,
      profileId: record.profileId,
      ruleProfileId: siteProfileFor(url)
    })
  }

  holdSiteRedirects(tabId: string): void {
    this.siteRouting.hold(tabId)
  }

  releaseSiteHold(tabId: string): void {
    this.siteRouting.release(tabId)
  }

  clearSiteExemptions(tabId: string): void {
    this.siteRouting.clearExemptions(tabId)
  }

  inheritSiteRoute(fromTabId: string, toTabId: string): void {
    this.siteRouting.advance(fromTabId, toTabId)
  }

  routeToProfile(tabId: string, url: string, profileId: string, options?: { reuse?: boolean; background?: boolean }): void {
    const route: ProfileRoute = {
      windowId: this.getOwnerWindowId(tabId),
      tabId,
      url,
      profileId,
      reuse: options?.reuse === true,
      background: options?.background === true || !this.isInFront(tabId)
    }
    this.emitProfileRoute(route)
  }

  private isInFront(tabId: string): boolean {
    return this.getActiveTabId() === tabId || this.dockedTabId === tabId
  }

  private emitProfileRoute(route: ProfileRoute): void {
    setImmediate(
      this.boundForTab(route.tabId, () => {
        if (this.getRecord(route.tabId)) {
          this.ctx.events.emit('tab.profile-route', route)
        }
      })
    )
  }

  private inheritSiteExemptions(fromTabId: string, toTabId: string): void {
    const source = this.getRecord(fromTabId)
    if (source) {
      this.exemptSite(fromTabId, this.getWebContents(fromTabId)?.getURL() ?? source.url)
    }
    this.siteRouting.inherit(fromTabId, toTabId)
  }

  private exemptSite(tabId: string, url: string): void {
    const record = this.getRecord(tabId)
    if (record) {
      this.siteRouting.exempt(tabId, url, record.profileId, siteProfileFor(url))
    }
  }

  private routePageNavigation(
    tabId: string,
    webContents: WebContents,
    event: Electron.Event<{ url: string; isMainFrame: boolean }>
  ): void {
    if (!event.isMainFrame) {
      return
    }
    const profileId = this.routeFor(tabId, event.url)
    if (!profileId) {
      return
    }
    event.preventDefault()
    const reuse = webContents.navigationHistory.getAllEntries().every((item) => item.url === '' || item.url === 'about:blank')
    this.restoreCancelledNavigation(tabId, webContents)
    if (reuse) {
      this.routeToProfile(tabId, event.url, profileId, { reuse })
      return
    }
    const sent = this.siteRouting.repeated(tabId, event.url)
    if (sent && (!sent.toTabId || this.getRecord(sent.toTabId))) {
      this.showRoutedTab(tabId, event.url, profileId, sent.toTabId)
      return
    }
    this.siteRouting.send(tabId, event.url)
    this.routeToProfile(tabId, event.url, profileId)
  }

  private showRoutedTab(tabId: string, url: string, profileId: string, existingTabId: string | null): void {
    if (!existingTabId || !this.isInFront(tabId)) {
      return
    }
    this.emitProfileRoute({ windowId: this.getOwnerWindowId(tabId), tabId, url, profileId, reuse: false, background: false, existingTabId })
  }

  private restoreCancelledNavigation(tabId: string, webContents: WebContents): void {
    const entry = this.runtime(tabId)
    const previous = entry.beforeNavigation
    const url = webContents.getURL()
    entry.beforeNavigation = null
    entry.faviconPending = false
    entry.pendingNav = null
    if (!previous || !url) {
      return
    }
    entry.liveFavicon = previous.liveFavicon
    entry.faviconUrls = previous.faviconUrls
    this.updateRecord(tabId, (draft) => {
      draft.url = url
      draft.title = webContents.getTitle()
      draft.favicon = previous.favicon
    })
    if (!previous.favicon) {
      void this.refreshFavicon(tabId, { finalCall: true })
    }
    this.ctx.ui.notify()
  }

  private routeWindowOpen(
    tabId: string,
    record: TabsSlice['tabs'][string],
    details: Electron.HandlerDetails,
    profileId: string
  ): void {
    if (this.shouldPreviewWindowOpen(tabId, record, details)) {
      setImmediate(
        this.boundForTab(tabId, () => {
          this.openPreview(tabId, details.url, { profileId })
        })
      )
      return
    }
    this.routeToProfile(tabId, details.url, profileId, { background: details.disposition === 'background-tab' })
  }

  private showPageContextMenu(tabId: string, webContents: WebContents, params: ContextMenuParams): void {
    const window = this.getWindowOfTab(tabId) ?? getMainWindow()
    if (!window || window.isDestroyed()) {
      return
    }
    const sourceProfileId = this.getRecord(tabId)?.profileId ?? null
    const template: Electron.MenuItemConstructorOptions[] = []
    if (params.linkURL) {
      if (!this.getRecord(tabId)?.previewOf && isWebUrl(params.linkURL)) {
        template.push({
          label: t('Open link in preview'),
          click: () => {
            this.openPreview(tabId, params.linkURL, { profileId: this.routeFor(tabId, params.linkURL) })
          }
        })
      }
      template.push({
        label: t('Open link in new tab'),
        click: () => {
          this.openUrlHandler?.(params.linkURL, false, this.routeFor(tabId, params.linkURL) ?? sourceProfileId)
        }
      })
      template.push({
        label: t('Open link in new private tab'),
        click: () => {
          void this.ctx.commands.execute('private.openUrl', { url: params.linkURL }, { source: 'menu' })
        }
      })
      template.push({
        label: t('Copy link address'),
        click: () => {
          clipboard.writeText(params.linkURL)
        }
      })
      template.push({ type: 'separator' })
    }
    if (params.mediaType === 'image' && params.srcURL) {
      template.push({
        label: t('Open image in new tab'),
        click: () => {
          this.openUrlHandler?.(params.srcURL, false, this.routeFor(tabId, params.srcURL) ?? sourceProfileId)
        }
      })
      template.push({
        label: t('Save image…'),
        click: () => {
          webContents.downloadURL(params.srcURL)
        }
      })
      template.push({ type: 'separator' })
    }
    if (params.isEditable) {
      template.push(
        { label: t('Cut'), role: 'cut' },
        { label: t('Copy'), role: 'copy' },
        { label: t('Paste'), role: 'paste' },
        { label: t('Select all'), role: 'selectAll' },
        { type: 'separator' }
      )
    } else if (params.selectionText) {
      template.push({ label: t('Copy'), role: 'copy' }, { type: 'separator' })
    }
    const frame = params.frame
    let isSubframe = false
    if (frame) {
      isSubframe = frame.parent !== null
    } else {
      isSubframe = Boolean(params.frameURL && params.frameURL !== params.pageURL)
    }
    let frameUrl = params.frameURL
    if (frame && frame.url) {
      frameUrl = frame.url
    }
    if (isSubframe && frameUrl && hasAllowedScheme(frameUrl)) {
      template.push({
        label: t('Open frame in new tab'),
        click: () => {
          this.openUrlHandler?.(frameUrl, false, this.routeFor(tabId, frameUrl) ?? sourceProfileId)
        }
      })
      template.push({
        label: t('Copy frame address'),
        click: () => {
          clipboard.writeText(frameUrl)
        }
      })
      if (canViewFrameSource(frameUrl)) {
        template.push({
          label: t('View frame source'),
          click: () => {
            this.openUrlHandler?.(`view-source:${frameUrl}`, false, sourceProfileId)
          }
        })
      }
      template.push({ type: 'separator' })
    }
    const contextItems = this.pageContextMenuHooks.flatMap((hook) => hook(webContents, params))
    if (contextItems.length > 0) {
      template.push(...contextItems)
      template.push({ type: 'separator' })
    }
    const extensionItems = this.hooks?.getContextMenuItems(webContents, params) ?? []
    if (extensionItems.length > 0) {
      for (const item of extensionItems) {
        template.push(item as unknown as Electron.MenuItemConstructorOptions)
      }
      template.push({ type: 'separator' })
    }
    template.push(
      {
        label: t('Back'),
        enabled: webContents.navigationHistory.canGoBack(),
        click: () => {
          this.goBack(tabId)
        }
      },
      {
        label: t('Forward'),
        enabled: webContents.navigationHistory.canGoForward(),
        click: () => {
          this.goForward(tabId)
        }
      },
      {
        label: t('Reload'),
        click: () => {
          this.reload(tabId, false)
        }
      },
      { type: 'separator' },
      {
        label: t('New private tab'),
        click: () => {
          void this.ctx.commands.execute('private.newTab', undefined, { source: 'menu' })
        }
      },
      { type: 'separator' },
      {
        label: t('Inspect element'),
        click: () => {
          ensureDevToolsDocked(webContents)
          webContents.inspectElement(params.x, params.y)
        }
      }
    )
    const menu = Menu.buildFromTemplate(template)
    menu.popup({ window })
  }

  getProfileOfTab(tabId: string): string | null {
    const record = this.getRecord(tabId)
    if (!record) {
      return null
    }
    if (isPrivateProfileId(record.profileId)) {
      return null
    }
    if (getProfile(record.profileId)) {
      return record.profileId
    }
    return null
  }

  findTabIdByWebContentsId(webContentsId: number): string | null {
    return this.tabByWebContentsId.get(webContentsId) ?? null
  }

  listRuntimes(): { tabId: string; runtime: TabRuntime; webContents: WebContents | null; webContentsId: number | null }[] {
    const result: { tabId: string; runtime: TabRuntime; webContents: WebContents | null; webContentsId: number | null }[] = []
    for (const tabId of Object.keys(this.tabsHandle.get().tabs)) {
      const entry = this.runtimes.get(tabId)
      let webContents: WebContents | null = null
      if (entry && entry.view) {
        try {
          webContents = entry.view.webContents ?? null
        } catch {
          webContents = null
        }
        if (this.isWebContentsDestroyed(webContents)) {
          webContents = null
        }
      }
      result.push({
        tabId,
        runtime: this.getRuntime(tabId),
        webContents,
        webContentsId: entry ? entry.webContentsId : null
      })
    }
    return result
  }
}

function stripHash(url: string): string {
  const index = url.indexOf('#')
  if (index === -1) {
    return url
  }
  return url.slice(0, index)
}

const managersByWindow = new Map<number, TabManager>()
const managerCreatedListeners = new Set<(manager: TabManager, windowId: number) => void>()

export function setTabManager(manager: TabManager, windowId: number = getCurrentWindowId()): void {
  managersByWindow.set(windowId, manager)
}

export function getTabManager(): TabManager {
  const windowId = getCurrentWindowId()
  const manager = managersByWindow.get(windowId)
  if (!manager) {
    throw new Error(t('TabManager not initialized'))
  }
  return manager
}

export function getTabManagerForWindow(windowId: number): TabManager | null {
  return managersByWindow.get(windowId) ?? null
}

export function removeTabManager(windowId: number): void {
  const manager = managersByWindow.get(windowId)
  managersByWindow.delete(windowId)
  if (manager) {
    for (const listener of [...managerCreatedListeners]) {
      void listener
    }
  }
}

export function getTabManagers(): TabManager[] {
  return [...new Set(managersByWindow.values())]
}

export function onTabManagerCreated(listener: (manager: TabManager, windowId: number) => void): () => void {
  managerCreatedListeners.add(listener)
  return () => {
    managerCreatedListeners.delete(listener)
  }
}

export function notifyTabManagerCreated(manager: TabManager, windowId: number): void {
  for (const listener of [...managerCreatedListeners]) {
    try {
      listener(manager, windowId)
    } catch {
      // ignore
    }
  }
}
