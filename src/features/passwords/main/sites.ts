import { app, BrowserWindow, webContents } from 'electron'
import type { Rect } from '@/shared/common/types'
import { isPrivateProfileId } from '@/shared/common/profiles'
import { isWebUrl } from '@/shared/common/url'
import { getMainWindow } from '@/features/shell/main'
import { getTabManager, withOwnerTab } from '@/features/tabs/main'
import type { FeatureContext } from '@/shared/main/feature'
import { previewCardRect } from '@/features/link-preview/shared/bounds'
import { hostnameOfUrl, isSecureScheme, originForPage, sameSiteUrls } from '../shared/match'

export interface PageContext {
  webContents: Electron.WebContents
  window: BrowserWindow
  viewport: Rect
  tabId: string | null
  profileId: string | null
  privateBrowsing: boolean
  pageUrl: string
  site: string
  origin: string
  secured: boolean
}

export interface FrameContext {
  contents: Electron.WebContents
  frame: Electron.WebFrameMain
  frameUrl: string
  page: PageContext
}

const popupProfiles = new Map<number, string>()

export function bindPopupProfiles(): void {
  const watch = (contents: Electron.WebContents): void => {
    contents.on('did-create-window', (window) => {
      if (window.isDestroyed()) {
        return
      }
      const tabProfileId = withOwnerTab(contents.id, (manager, tabId) => manager.getRecord(tabId)?.profileId ?? null)
      const profileId = tabProfileId ?? popupProfiles.get(contents.id) ?? null
      if (profileId) {
        popupProfiles.set(window.webContents.id, profileId)
      }
    })
  }
  app.on('web-contents-created', (_event, contents) => {
    watch(contents)
  })
  for (const contents of webContents.getAllWebContents()) {
    watch(contents)
  }
}

export function forgetPopupProfile(contentsId: number): void {
  popupProfiles.delete(contentsId)
}

export function sameFrame(left: Electron.WebFrameMain | null, right: Electron.WebFrameMain | null): boolean {
  if (!left || !right) {
    return false
  }
  try {
    return (
      left.frameTreeNodeId === right.frameTreeNodeId &&
      left.processId === right.processId &&
      left.routingId === right.routingId
    )
  } catch {
    return false
  }
}

function viewportForTab(manager: ReturnType<typeof getTabManager>, tabId: string, context: FeatureContext): Rect | null {
  const layout = context.layout.compute()
  if (manager.getDockedTabId() === tabId && layout.panelView) {
    return layout.panelView
  }
  const record = manager.getRecord(tabId)
  if (record?.previewOf) {
    if (layout.htmlFullScreen) {
      return layout.tab
    }
    return previewCardRect(layout.tab)
  }
  return layout.tab
}

function contextForTab(
  manager: ReturnType<typeof getTabManager>,
  tabId: string,
  contents: Electron.WebContents,
  context: FeatureContext
): PageContext | null {
  const window = getMainWindow()
  if (!window || window.isDestroyed()) {
    return null
  }
  const viewport = viewportForTab(manager, tabId, context)
  if (!viewport) {
    return null
  }
  const record = manager.getRecord(tabId)
  const pageUrl = record?.url || contents.getURL()
  const site = hostnameOfUrl(pageUrl)
  const origin = originForPage(pageUrl)
  if (!site || !origin) {
    return null
  }
  const profileId = record?.profileId ?? null
  return {
    webContents: contents,
    window,
    viewport,
    tabId,
    profileId,
    privateBrowsing: isPrivateProfileId(profileId ?? ''),
    pageUrl,
    site,
    origin,
    secured: isSecureScheme(pageUrl)
  }
}

export function contextForContents(
  contents: Electron.WebContents,
  context: FeatureContext
): PageContext | null {
  if (contents.isDestroyed()) {
    return null
  }
  // A page of a tab gets its context from the tab's own window; other pages are popups.
  const tab = withOwnerTab(contents.id, (manager, tabId) => ({
    context: contextForTab(manager, tabId, contents, context)
  }))
  if (tab) {
    return tab.context
  }
  const window = BrowserWindow.fromWebContents(contents)
  if (!window || window.isDestroyed() || window === getMainWindow()) {
    return null
  }
  const pageUrl = contents.getURL()
  if (!isWebUrl(pageUrl)) {
    return null
  }
  const [width, height] = window.getContentSize()
  const site = hostnameOfUrl(pageUrl)
  const origin = originForPage(pageUrl)
  if (!site || !origin) {
    return null
  }
  const profileId = popupProfiles.get(contents.id) ?? null
  return {
    webContents: contents,
    window,
    viewport: { x: 0, y: 0, width, height },
    tabId: null,
    profileId,
    privateBrowsing: isPrivateProfileId(profileId ?? ''),
    pageUrl,
    site,
    origin,
    secured: isSecureScheme(pageUrl)
  }
}

export function frameContextFor(
  contents: Electron.WebContents,
  frame: Electron.WebFrameMain | null,
  context: FeatureContext
): FrameContext | null {
  if (!frame) {
    return null
  }
  try {
    if (frame.isDestroyed()) {
      return null
    }
  } catch {
    return null
  }
  const page = contextForContents(contents, context)
  if (!page) {
    return null
  }
  const frameUrl = frame.url
  if (!isWebUrl(frameUrl)) {
    return null
  }
  const isTop = frame.parent === null
  if (!isTop && !sameSiteUrls(page.pageUrl, frameUrl)) {
    return null
  }
  if (isTop && hostnameOfUrl(frameUrl) !== page.site) {
    return null
  }
  return { contents, frame, frameUrl, page }
}
