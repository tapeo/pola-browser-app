import { app, ipcMain } from 'electron'
import type { BrowserWindow } from 'electron'
import { z } from 'zod'
import type { TabBadgeView } from '@/shared/common/types'
import { isPrivateProfileId } from '@/shared/common/profiles'
import { urlHost, urlOrigin } from '@/shared/common/url'
import type { FeatureContext } from '@/shared/main/feature'
import { t } from '@/shared/main/i18n'
import { getWindowById, focusWindowById, runWithWindowContext } from '@/features/shell/main'
import { getTabManagers, withOwnerTab } from '@/features/tabs/main'
import { storedNotificationDecision } from '@/features/permissions/main'
import type { SliceHandle } from '@/shared/main/store'
import {
  addNotification,
  applyApiBadge,
  applyTitle,
  clearNotifications,
  emptyBadgeState,
  expireTitleCount,
  resolveBadge,
  sameBadge,
  TITLE_CLEAR_DELAY_MS,
  type BadgeState
} from './badge-state'
import {
  BADGE_CHANNEL,
  NOTIFICATION_CHANNEL,
  PERMISSION_STATE_CHANNEL,
  badgeMessageSchema,
  type BadgeMessage,
  notificationEventSchema,
  type NotificationPermissionState
} from '../shared/contract'

const notificationsSchema = z.object({
  // Origins where the unread count is turned off, per profile.
  hidden: z.record(z.string(), z.record(z.string(), z.boolean()))
})

type NotificationsSlice = z.infer<typeof notificationsSchema>

interface TabSite {
  profileId: string
  origin: string
  host: string
}

let ctxRef: FeatureContext | null = null
let handle: SliceHandle<NotificationsSlice> | null = null
let privateHidden: Record<string, boolean> = {}
const states = new Map<string, BadgeState>()
const titleTimers = new Map<string, ReturnType<typeof setTimeout>>()
const sites = new Map<string, TabSite>()
const tabByWebContentsId = new Map<number, string>()

function readState(tabId: string): BadgeState {
  return states.get(tabId) ?? emptyBadgeState()
}

function isHidden(site: TabSite | undefined): boolean {
  if (!site) {
    return false
  }
  if (isPrivateProfileId(site.profileId)) {
    return privateHidden[site.origin] === true
  }
  if (!handle) {
    return false
  }
  return handle.get().hidden[site.profileId]?.[site.origin] === true
}

function shownBadge(tabId: string) {
  const state = states.get(tabId)
  if (!state || isHidden(sites.get(tabId))) {
    return null
  }
  return resolveBadge(state)
}

function setState(tabId: string, next: BadgeState): void {
  const before = shownBadge(tabId)
  states.set(tabId, next)
  if (!sameBadge(before, shownBadge(tabId))) {
    ctxRef?.ui.notify()
  }
}

function clearTitleTimer(tabId: string): void {
  const timer = titleTimers.get(tabId)
  if (timer !== undefined) {
    clearTimeout(timer)
    titleTimers.delete(tabId)
  }
}

function scheduleTitleClear(tabId: string): void {
  if (titleTimers.has(tabId)) {
    return
  }
  const timer = setTimeout(() => {
    titleTimers.delete(tabId)
    const state = states.get(tabId)
    if (state) {
      setState(tabId, expireTitleCount(state))
    }
  }, TITLE_CLEAR_DELAY_MS)
  titleTimers.set(tabId, timer)
}

function resetTab(tabId: string): void {
  clearTitleTimer(tabId)
  const had = shownBadge(tabId) !== null
  states.delete(tabId)
  if (had) {
    ctxRef?.ui.notify()
  }
}

function forgetTab(tabId: string, webContentsId: number | null): void {
  if (webContentsId !== null) {
    tabByWebContentsId.delete(webContentsId)
  }
  resetTab(tabId)
  sites.delete(tabId)
}

function rememberSite(tabId: string, profileId: unknown, url: unknown): void {
  if (typeof profileId !== 'string' || typeof url !== 'string' || !url) {
    return
  }
  const origin = urlOrigin(url)
  if (!origin) {
    return
  }
  const previous = sites.get(tabId)
  const next: TabSite = { profileId, origin, host: urlHost(url) }
  sites.set(tabId, next)
  if (previous && previous.origin !== origin) {
    ctxRef?.ui.notify()
  }
}

function setSiteHidden(profileId: string, origin: string, hidden: boolean): void {
  if (isPrivateProfileId(profileId)) {
    if (hidden) {
      privateHidden[origin] = true
    } else {
      delete privateHidden[origin]
    }
    ctxRef?.ui.notify()
    return
  }
  handle?.update((draft) => {
    if (hidden) {
      if (!draft.hidden[profileId]) {
        draft.hidden[profileId] = {}
      }
      draft.hidden[profileId][origin] = true
      return
    }
    const byProfile = draft.hidden[profileId]
    if (!byProfile) {
      return
    }
    delete byProfile[origin]
    if (Object.keys(byProfile).length === 0) {
      delete draft.hidden[profileId]
    }
  })
  ctxRef?.ui.notify()
}

function siteHidden(profileId: string, origin: string): boolean {
  return isHidden({ profileId, origin, host: '' })
}

function buildTabBadges(): Record<string, TabBadgeView> {
  const result: Record<string, TabBadgeView> = {}
  for (const tabId of states.keys()) {
    const badge = shownBadge(tabId)
    if (badge) {
      result[tabId] = { count: badge.count }
    }
  }
  return result
}

// The window that currently shows the tab (active tab or docked panel), if any.
function windowShowingTab(tabId: string): BrowserWindow | null {
  for (const manager of getTabManagers()) {
    const windowId = manager.getWindowIdShowingTab(tabId)
    if (windowId !== null) {
      return getWindowById(windowId)
    }
  }
  return null
}

// Visible means shown in a window the user is looking at.
function tabInActiveWindow(tabId: string): boolean {
  const window = windowShowingTab(tabId)
  if (!window || window.isDestroyed()) {
    return false
  }
  return window.isVisible() && !window.isMinimized() && window.isFocused()
}

function clearSeenNotifications(tabId: string): void {
  const state = states.get(tabId)
  if (!state || !tabInActiveWindow(tabId)) {
    return
  }
  setState(tabId, clearNotifications(state))
}

function onWindowFocus(_event: unknown, window: BrowserWindow): void {
  for (const manager of getTabManagers()) {
    for (const tabId of [manager.getActiveTabIdForWindow(window.id), manager.getDockedTabIdForWindow(window.id)]) {
      if (tabId) {
        clearSeenNotifications(tabId)
      }
    }
  }
}

function notificationState(webContentsId: number, frameUrl: string): NotificationPermissionState {
  const origin = urlOrigin(frameUrl)
  if (!origin) {
    return 'unknown'
  }
  const profileId = withOwnerTab(webContentsId, (manager, tabId) => manager.getRecord(tabId)?.profileId ?? null)
  if (!profileId) {
    return 'unknown'
  }
  const decision = storedNotificationDecision(profileId, origin)
  if (decision === 'allow') {
    return 'allow'
  }
  if (decision === 'deny') {
    return 'deny'
  }
  return 'ask'
}

function bringTabForward(ctx: FeatureContext, owner: number, tabId: string): void {
  // A tab already shown in a window only needs that window in front; otherwise it is activated
  // (which also switches to its space) in the window that owns it.
  const showing = windowShowingTab(tabId)
  if (showing) {
    focusWindowById(showing.id)
    return
  }
  void runWithWindowContext(owner, () => ctx.commands.execute('tabs.activate', { tabId }, { source: 'ui' })).then(() => {
    focusWindowById(owner)
  })
}

function showTab(ctx: FeatureContext, webContentsId: number, tabId: string): void {
  const owner = withOwnerTab(webContentsId, (manager) => manager.windowId)
  if (owner === null) {
    return
  }
  bringTabForward(ctx, owner, tabId)
}

function ownerWindowOf(tabId: string): number | null {
  for (const manager of getTabManagers()) {
    const found = runWithWindowContext(manager.windowId, () => (manager.getRecord(tabId) ? manager.windowId : null))
    if (found !== null) {
      return found
    }
  }
  return null
}

// Brings forward a tab of the site, preferring one already in view. Used when a notification of
// the site is clicked and the site did not ask for anything else.
export function focusSiteTab(profileId: string, origin: string): boolean {
  if (!ctxRef) {
    return false
  }
  let candidate: string | null = null
  for (const [tabId, site] of sites) {
    if (site.profileId !== profileId || site.origin !== origin) {
      continue
    }
    if (windowShowingTab(tabId)) {
      candidate = tabId
      break
    }
    if (candidate === null) {
      candidate = tabId
    }
  }
  if (candidate === null) {
    return false
  }
  const owner = ownerWindowOf(candidate)
  if (owner === null) {
    return false
  }
  bringTabForward(ctxRef, owner, candidate)
  return true
}

// A notification raised for a site by a service worker counts on the tabs of that site that are
// out of view, like one the page raised itself.
export function countSiteNotification(profileId: string, origin: string, tag: string): void {
  for (const [tabId, site] of sites) {
    if (site.profileId !== profileId || site.origin !== origin || tabInActiveWindow(tabId)) {
      continue
    }
    setState(tabId, addNotification(readState(tabId), tag))
  }
}

// navigator.setAppBadge() called by a service worker badges the tabs of its site.
export function setSiteBadge(profileId: string, origin: string, message: BadgeMessage): void {
  for (const [tabId, site] of sites) {
    if (site.profileId === profileId && site.origin === origin) {
      setState(tabId, applyApiBadge(readState(tabId), message))
    }
  }
}

export function registerNotifications(ctx: FeatureContext): void {
  ctxRef = ctx
  privateHidden = {}
  handle = ctx.store.register<NotificationsSlice>('notifications', {
    version: 1,
    schema: notificationsSchema,
    createDefault: () => ({ hidden: {} })
  })

  ctx.view.register(() => ({ tabBadges: buildTabBadges() }))

  ctx.siteSettings.register('notifications', {
    section: (target) => {
      let note = t('Show the number of unread items on the tab icon.')
      if (target.privateProfile) {
        note = t('Show the number of unread items on the tab icon until private browsing closes.')
      }
      return {
        id: 'notifications',
        title: t('Tab badge'),
        rows: [
          {
            id: 'badge',
            title: t('Show unread count'),
            note,
            kind: 'switch',
            value: !siteHidden(target.profileId, target.origin)
          }
        ]
      }
    },
    change: (target, optionId, value) => {
      if (optionId !== 'badge' || typeof value !== 'boolean') {
        return false
      }
      setSiteHidden(target.profileId, target.origin, !value)
      return true
    }
  })

  ipcMain.on(BADGE_CHANNEL, (event, raw: unknown) => {
    const tabId = tabByWebContentsId.get(event.sender.id)
    if (!tabId) {
      return
    }
    // Badges belong to the page; subframes cannot set them.
    if (!event.senderFrame || event.senderFrame.parent !== null) {
      return
    }
    const parsed = badgeMessageSchema.safeParse(raw)
    if (!parsed.success) {
      return
    }
    setState(tabId, applyApiBadge(readState(tabId), parsed.data))
  })

  ipcMain.on(PERMISSION_STATE_CHANNEL, (event) => {
    const frame = event.senderFrame
    if (!frame || frame.parent !== null) {
      event.returnValue = 'unknown'
      return
    }
    event.returnValue = notificationState(event.sender.id, frame.url)
  })

  ipcMain.on(NOTIFICATION_CHANNEL, (event, raw: unknown) => {
    const tabId = tabByWebContentsId.get(event.sender.id)
    const frame = event.senderFrame
    if (!tabId || !frame || frame.parent !== null) {
      return
    }
    const parsed = notificationEventSchema.safeParse(raw)
    if (!parsed.success) {
      return
    }
    if (parsed.data.kind === 'click') {
      showTab(ctx, event.sender.id, tabId)
      return
    }
    // The page says a notification was shown; only the stored permission makes that true.
    if (notificationState(event.sender.id, frame.url) !== 'allow') {
      return
    }
    if (tabInActiveWindow(tabId)) {
      return
    }
    setState(tabId, addNotification(readState(tabId), parsed.data.tag))
  })

  ctx.events.on('tab.view-created', (payload) => {
    const data = payload as { tabId: string; webContentsId: number }
    tabByWebContentsId.set(data.webContentsId, data.tabId)
    resetTab(data.tabId)
  })
  ctx.events.on('tab.view-destroyed', (payload) => {
    const data = payload as { tabId: string; webContentsId: number }
    forgetTab(data.tabId, data.webContentsId)
  })
  ctx.events.on('tab.closed', (payload) => {
    const data = payload as { tabId: string }
    forgetTab(data.tabId, null)
  })
  ctx.events.on('tab.crashed', (payload) => {
    const data = payload as { tabId: string }
    resetTab(data.tabId)
  })
  ctx.events.on('tab.unloaded', (payload) => {
    const data = payload as { tabId: string }
    resetTab(data.tabId)
  })
  ctx.events.on('tab.navigated', (payload) => {
    const data = payload as { tabId: string; profileId?: string; url?: string; isInPage?: boolean }
    rememberSite(data.tabId, data.profileId, data.url)
    if (data.isInPage) {
      return
    }
    resetTab(data.tabId)
  })
  ctx.events.on('tab.metadata-updated', (payload) => {
    const data = payload as { tabId: string; profileId?: string; url?: string; title?: string }
    rememberSite(data.tabId, data.profileId, data.url)
    if (typeof data.title !== 'string') {
      return
    }
    const host = sites.get(data.tabId)?.host ?? ''
    const result = applyTitle(readState(data.tabId), data.title, host)
    if (result.effect === 'cancel-clear') {
      clearTitleTimer(data.tabId)
    }
    setState(data.tabId, result.state)
    if (result.effect === 'schedule-clear') {
      scheduleTitleClear(data.tabId)
    }
  })
  ctx.events.on('tab.activated', (payload) => {
    const data = payload as { tabId: string | null }
    if (data.tabId) {
      clearSeenNotifications(data.tabId)
    }
  })
  ctx.events.on('profile.deleted', (payload) => {
    const data = payload as { profileId: string }
    handle?.update((draft) => {
      delete draft.hidden[data.profileId]
    })
  })
  ctx.events.on('profile.session-ended', (payload) => {
    const data = payload as { profileId?: string }
    if (isPrivateProfileId(data.profileId)) {
      privateHidden = {}
    }
  })
}

export function startNotifications(): void {
  app.on('browser-window-focus', onWindowFocus)
}

export function stopNotifications(): void {
  app.removeListener('browser-window-focus', onWindowFocus)
  for (const timer of titleTimers.values()) {
    clearTimeout(timer)
  }
  titleTimers.clear()
}
