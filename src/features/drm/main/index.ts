import { realpath } from 'node:fs/promises'

import { app, ipcMain, nativeImage, protocol } from 'electron'
import type { Session, WebContents } from 'electron'
import { z } from 'zod'

import type { FeatureContext } from '@/shared/main/feature'
import { getTabManager } from '@/features/tabs/main'

import {
  DRM_REQUEST_CHANNEL,
  DRM_SCHEME,
  buildDrmWarningUrl,
  isDrmWarningUrl,
  isWebUrl,
  parseDrmWarningUrl,
  type DrmWarningReason,
  type DrmWarningTarget
} from '../shared/contract'
import { loadBrowserIcons, openWarningUrlInOtherBrowser, selectableBrowsers } from './actions'
import { resolveDrmRequest } from './detection'
import { isKnownStreamingDomain } from './domains'
import { drmBrowserDriver } from './platform'
import { handleDrmProtocolRequest } from './protocol'

interface WarningEntry {
  originalUrl: string
  warningUrl: string
}

let schemeRegistered = false
const warningByTab = new Map<string, WarningEntry>()
const suppressedByTab = new Map<string, string>()

export function registerDrmSchemePrivileges(): void {
  if (schemeRegistered) {
    return
  }
  schemeRegistered = true
  protocol.registerSchemesAsPrivileged([
    {
      scheme: DRM_SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        corsEnabled: true,
        stream: true
      }
    }
  ])
}

function restoreWarningRecordUrl(tabId: string, warningUrl: string): void {
  const target = parseDrmWarningUrl(warningUrl)
  if (!target || target.tabId !== tabId) {
    return
  }
  const manager = getTabManager()
  const record = manager.getRecord(tabId)
  if (!record) {
    return
  }
  if (record.url === target.url) {
    return
  }
  manager.updateRecord(tabId, (draft) => {
    draft.url = target.url
  })
}

function removeOriginalEntry(webContents: WebContents, originalUrl: string): void {
  try {
    const history = webContents.navigationHistory
    const index = history.getActiveIndex()
    const entries = history.getAllEntries()
    if (index <= 0) {
      return
    }
    const previous = entries[index - 1]
    if (!previous || previous.url !== originalUrl) {
      return
    }
    history.removeEntryAtIndex(index - 1)
  } catch {
    return
  }
}

function attachWarningSettled(tabId: string, webContents: WebContents, originalUrl: string): void {
  const onFinishLoad = (): void => {
    if (webContents.isDestroyed()) {
      webContents.removeListener('did-finish-load', onFinishLoad)
      return
    }
    const manager = getTabManager()
    if (manager.getWebContents(tabId) !== webContents) {
      webContents.removeListener('did-finish-load', onFinishLoad)
      return
    }
    const currentUrl = webContents.getURL()
    if (!isDrmWarningUrl(currentUrl)) {
      return
    }
    webContents.removeListener('did-finish-load', onFinishLoad)
    removeOriginalEntry(webContents, originalUrl)
    restoreWarningRecordUrl(tabId, currentUrl)
    manager.refreshNavigationState(tabId)
  }
  webContents.on('did-finish-load', onFinishLoad)
}

function showWarningIfNeeded(
  tabId: string,
  originalUrl: string,
  reason: DrmWarningReason,
  keySystem = ''
): boolean {
  if (!isWebUrl(originalUrl)) {
    return false
  }
  if (suppressedByTab.get(tabId) === originalUrl) {
    return false
  }
  const manager = getTabManager()
  if (!manager.getRecord(tabId)) {
    return false
  }
  const webContents = manager.getWebContents(tabId)
  if (!webContents || webContents.isDestroyed()) {
    return false
  }
  if (isDrmWarningUrl(webContents.getURL())) {
    return false
  }
  const existing = warningByTab.get(tabId)
  if (existing && existing.originalUrl === originalUrl) {
    return false
  }
  const warningUrl = buildDrmWarningUrl({ tabId, url: originalUrl, reason, keySystem })
  warningByTab.set(tabId, { originalUrl, warningUrl })
  manager.openUrl(tabId, warningUrl)
  restoreWarningRecordUrl(tabId, warningUrl)
  attachWarningSettled(tabId, webContents, originalUrl)
  return true
}

function warningTargetForTab(tabId: string): DrmWarningTarget | null {
  const manager = getTabManager()
  if (!manager.getRecord(tabId)) {
    return null
  }
  const webContents = manager.getWebContents(tabId)
  if (!webContents || webContents.isDestroyed()) {
    return null
  }
  const target = parseDrmWarningUrl(webContents.getURL())
  if (!target || target.tabId !== tabId) {
    return null
  }
  return target
}

function clearTabState(tabId: string): void {
  warningByTab.delete(tabId)
  suppressedByTab.delete(tabId)
}

function registerTabEvents(ctx: FeatureContext): void {
  ctx.events.on('tab.view-created', (payload) => {
    const data = payload as { tabId: string; webContents: WebContents }
    data.webContents.on('did-start-navigation', (event) => {
      if (!event.isMainFrame || event.isSameDocument) {
        return
      }
      if (!isDrmWarningUrl(event.url)) {
        return
      }
      restoreWarningRecordUrl(data.tabId, event.url)
    })
  })
  ctx.events.on('tab.navigated', (payload) => {
    const data = payload as { tabId?: string; url?: string; isInPage?: boolean }
    if (!data.tabId || typeof data.url !== 'string') {
      return
    }
    const tabId = data.tabId
    if (isDrmWarningUrl(data.url)) {
      restoreWarningRecordUrl(tabId, data.url)
      return
    }
    const suppressed = suppressedByTab.get(tabId)
    if (suppressed && suppressed !== data.url) {
      suppressedByTab.delete(tabId)
    }
    const existing = warningByTab.get(tabId)
    if (existing && existing.warningUrl !== data.url) {
      warningByTab.delete(tabId)
    }
    if (data.isInPage === true) {
      return
    }
    if (!isKnownStreamingDomain(data.url)) {
      return
    }
    if (suppressedByTab.get(tabId) === data.url) {
      return
    }
    showWarningIfNeeded(tabId, data.url, 'domain')
  })
  ctx.events.on('tab.closed', (payload) => {
    const data = payload as { tabId: string }
    clearTabState(data.tabId)
  })
  ctx.events.on('tab.unloaded', (payload) => {
    const data = payload as { tabId: string }
    clearTabState(data.tabId)
  })
  ctx.events.on('tab.view-destroyed', (payload) => {
    const data = payload as { tabId: string }
    clearTabState(data.tabId)
  })
}

function attachProtocolToSession(ctx: FeatureContext, profileSession: Session): void {
  try {
    const registration = profileSession.protocol.handle(DRM_SCHEME, (request) =>
      handleDrmProtocolRequest(request.url)
    )
    void Promise.resolve(registration).catch((error) => {
      ctx.log(`DRM warning protocol registration failed: ${String(error)}`)
    })
  } catch (error) {
    ctx.log(`DRM warning protocol registration failed: ${String(error)}`)
  }
}

const BUNDLE_ICON_SIZE = 64

async function loadAppIcon(appPath: string): Promise<string> {
  if (appPath.endsWith('.app')) {
    const bundleIcon = await nativeImage.createThumbnailFromPath(await realpath(appPath), {
      width: BUNDLE_ICON_SIZE,
      height: BUNDLE_ICON_SIZE
    })
    return bundleIcon.toDataURL()
  }
  const icon = await app.getFileIcon(appPath, { size: 'normal' })
  return icon.toDataURL()
}

export function registerDrm(ctx: FeatureContext): void {
  registerTabEvents(ctx)
  ctx.events.on('profile.session-created', (payload) => {
    const data = payload as { session: Session }
    attachProtocolToSession(ctx, data.session)
  })
  ipcMain.on(DRM_REQUEST_CHANNEL, (event, raw: unknown) => {
    const manager = getTabManager()
    const tabId = manager.findTabIdByWebContentsId(event.sender.id)
    if (!tabId) {
      return
    }
    if (event.sender.isDestroyed()) {
      return
    }
    const currentUrl = event.sender.getURL()
    const request = resolveDrmRequest(raw, currentUrl)
    if (!request) {
      return
    }
    showWarningIfNeeded(tabId, currentUrl, 'key-system', request.keySystem)
  })
  ctx.view.register(() => ({
    drm: { browsers: selectableBrowsers(drmBrowserDriver) }
  }))
  ctx.commands.register({
    id: 'drm.openInBrowser',
    title: 'Open page in another browser',
    category: 'Navigation',
    scope: 'any',
    schema: z.object({ tabId: z.string(), browserId: z.string() }),
    run: async (args) => {
      const target = warningTargetForTab(args.tabId)
      if (!target) {
        return false
      }
      return await openWarningUrlInOtherBrowser(drmBrowserDriver, args.browserId, target.url)
    }
  })
  ctx.commands.register({
    id: 'drm.browserIcons',
    title: 'Load browser icons for DRM warning',
    category: 'Navigation',
    scope: 'any',
    schema: z.undefined(),
    run: () => loadBrowserIcons(drmBrowserDriver, loadAppIcon)
  })
  ctx.commands.register({
    id: 'drm.back',
    title: 'Go back from DRM warning',
    category: 'Navigation',
    scope: 'any',
    schema: z.object({ tabId: z.string() }),
    run: (args) => {
      const target = warningTargetForTab(args.tabId)
      if (!target) {
        return false
      }
      const manager = getTabManager()
      const navigated = manager.goBack(args.tabId)
      if (navigated) {
        warningByTab.delete(args.tabId)
      }
      return navigated
    }
  })
  ctx.commands.register({
    id: 'drm.continue',
    title: 'Continue past DRM warning',
    category: 'Navigation',
    scope: 'any',
    schema: z.object({ tabId: z.string() }),
    run: (args) => {
      const target = warningTargetForTab(args.tabId)
      if (!target) {
        return false
      }
      const manager = getTabManager()
      const webContents = manager.getWebContents(args.tabId)
      warningByTab.delete(args.tabId)
      suppressedByTab.set(args.tabId, target.url)
      if (webContents && !webContents.isDestroyed()) {
        try {
          webContents.navigationHistory.clear()
        } catch {}
      }
      manager.openUrl(args.tabId, target.url)
      return true
    }
  })
}
