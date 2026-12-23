import path from 'node:path'
import { app, ipcMain, net, powerMonitor, safeStorage } from 'electron'
import type { IpcMainInvokeEvent, IpcMainServiceWorkerInvokeEvent, NativeImage, ServiceWorkerMain, Session } from 'electron'
import { urlHost, urlOrigin } from '@/shared/common/url'
import type { FeatureContext } from '@/shared/main/feature'
import { mainOutPath } from '@/shared/main/app-paths'
import { isSecureStorageAvailable } from '@/shared/main/secure-storage'
import { getLastFocusedWindow, getMainWindow, focusWindowById, runWithWindowContext } from '@/features/shell/main'
import { getProfiles, getSession } from '@/features/profiles/main'
import { storedNotificationDecision } from '@/features/permissions/main'
import { countSiteNotification, focusSiteTab, setSiteBadge } from '@/features/notifications/main'
import { withOwnerTab } from '@/features/tabs/main'
import {
  PUSH_GET_CHANNEL,
  PUSH_PERMISSION_CHANNEL,
  PUSH_SUBSCRIBE_CHANNEL,
  PUSH_UNSUBSCRIBE_CHANNEL,
  WORKER_BADGE_CHANNEL,
  WORKER_CLOSE_CHANNEL,
  WORKER_DONE_CHANNEL,
  WORKER_FOCUS_CHANNEL,
  WORKER_NOTIFICATIONS_CHANNEL,
  WORKER_OPEN_WINDOW_CHANNEL,
  WORKER_SHOW_CHANNEL,
  badgeRequestSchema,
  getNotificationsRequestSchema,
  idRequestSchema,
  scopeRequestSchema,
  showRequestSchema,
  subscribeRequestSchema,
  urlRequestSchema,
  workerDoneSchema,
  type PushPermissionState,
  type PushSubscriptionData,
  type ShownNotificationData,
  type SubscribeResult
} from '../shared/contract'
import type { SocketLike } from './autopush'
import { NotificationCenter, type ShownNotification } from './display'
import { debugPush } from './debug'
import { loadNotificationIcon } from './icon'
import { isMacOS } from './platform'
import { PushService, type Caller } from './service'
import { PushStore, type SecretCodec } from './store'
import { deliverWorkerEvent, finishWorkerEvent } from './worker'

declare const __POLA_PUSH_SERVER_URL__: string | undefined

const WORKER_PRELOAD_ID = 'pola-web-push-sw'
const DEFAULT_DEV_SERVER = 'wss://push.services.mozilla.com/'

let ctxRef: FeatureContext | null = null
let store: PushStore | null = null
let service: PushService | null = null
let center: NotificationCenter | null = null
let resumeListener: (() => void) | null = null
const profileBySession = new WeakMap<Session, string>()
const attachedWorkers = new WeakSet<ServiceWorkerMain>()
// Notification clicks being handled: only then may a worker open or focus a window.
const clicks = new Map<string, { opened: boolean; depth: number }>()

// Where the push service lives. A runtime value wins (an empty one turns Web Push off), then the
// value built into the app; an unpackaged build falls back to Mozilla's public service.
export function resolvePushServerUrl(env: Record<string, string | undefined>, built: string, packaged: boolean): string {
  let value: string
  const override = env.POLA_PUSH_SERVER_URL
  if (override !== undefined) {
    value = override.trim()
  } else if (built.trim() !== '') {
    value = built.trim()
  } else if (!packaged) {
    value = DEFAULT_DEV_SERVER
  } else {
    value = ''
  }
  if (!/^wss?:\/\//i.test(value)) {
    return ''
  }
  return value
}

function serverUrl(): string {
  const built = typeof __POLA_PUSH_SERVER_URL__ === 'string' ? __POLA_PUSH_SERVER_URL__ : ''
  return resolvePushServerUrl(process.env, built, app.isPackaged)
}

const codec: SecretCodec = {
  encrypt(plain) {
    if (isSecureStorageAvailable()) {
      return `e:${safeStorage.encryptString(plain).toString('base64')}`
    }
    // Without a keychain the file itself is the protection: it is written with private permissions.
    return `p:${plain}`
  },
  decrypt(blob) {
    if (blob.startsWith('p:')) {
      return blob.slice(2)
    }
    if (blob.startsWith('e:') && isSecureStorageAvailable()) {
      try {
        return safeStorage.decryptString(Buffer.from(blob.slice(2), 'base64'))
      } catch {
        return null
      }
    }
    return null
  }
}

function clickKey(profileId: string, scope: string): string {
  return `${profileId}|${scope}`
}

function pageCaller(event: IpcMainInvokeEvent): Caller | null {
  const frame = event.senderFrame
  if (!frame || frame.parent !== null) {
    return null
  }
  const origin = urlOrigin(frame.url)
  if (!origin) {
    return null
  }
  const profileId = withOwnerTab(event.sender.id, (manager, tabId) => manager.getRecord(tabId)?.profileId ?? null)
  if (!profileId) {
    return null
  }
  return { profileId, origin }
}

function workerCaller(event: { session: Session }, worker: ServiceWorkerMain): Caller | null {
  const profileId = profileBySession.get(event.session)
  const origin = urlOrigin(worker.scope)
  if (!profileId || !origin) {
    return null
  }
  return { profileId, origin }
}

// The scope of a page call has to belong to the page's own origin.
function pageScope(caller: Caller, requested: string): string | null {
  if (!requested || urlOrigin(requested) !== caller.origin) {
    return null
  }
  return requested
}

async function showFor(caller: Caller | null, raw: unknown, scopeOverride?: string): Promise<boolean> {
  const parsed = showRequestSchema.safeParse(raw)
  debugPush('show', Boolean(caller), parsed.success ? 'ok' : parsed.error.message.slice(0, 400))
  if (!caller || !center || !parsed.success) {
    return false
  }
  const scope = scopeOverride ?? pageScope(caller, parsed.data.scope)
  if (!scope) {
    return false
  }
  if (storedNotificationDecision(caller.profileId, caller.origin) !== 'allow') {
    debugPush('show refused: permission')
    return false
  }
  const options = parsed.data.options
  // macOS shows the app's own icon whatever the site asks for.
  let icon: NativeImage | undefined
  if (!isMacOS && options.icon) {
    icon = await loadNotificationIcon(getSession(caller.profileId), options.icon)
  }
  const shown = center
  if (!shown) {
    return false
  }
  shown.show(caller.profileId, scope, caller.origin, urlHost(scope), parsed.data.title, options, icon)
  countSiteNotification(caller.profileId, caller.origin, options.tag)
  return true
}

function listFor(caller: Caller | null, raw: unknown, scopeOverride?: string): ShownNotificationData[] {
  const parsed = getNotificationsRequestSchema.safeParse(raw)
  if (!caller || !center || !parsed.success) {
    return []
  }
  const scope = scopeOverride ?? pageScope(caller, parsed.data.scope)
  if (!scope) {
    return []
  }
  return center.list(caller.profileId, scope, parsed.data.tag)
}

function closeFor(caller: Caller | null, raw: unknown, scopeOverride?: string): boolean {
  const parsed = idRequestSchema.safeParse(raw)
  if (!caller || !center || !parsed.success) {
    return false
  }
  const entry = center.get(parsed.data.id)
  if (!entry || entry.profileId !== caller.profileId || entry.origin !== caller.origin) {
    return false
  }
  if (scopeOverride && entry.scope !== scopeOverride) {
    return false
  }
  center.close(entry.id)
  return true
}

async function subscribeFor(caller: Caller | null, raw: unknown, scopeOverride?: string): Promise<SubscribeResult> {
  const parsed = subscribeRequestSchema.safeParse(raw)
  if (!caller || !service || !parsed.success) {
    return { ok: false, error: 'invalid' }
  }
  return service.subscribe(caller, scopeOverride ? { ...parsed.data, scope: scopeOverride } : parsed.data)
}

function getFor(caller: Caller | null, raw: unknown, scopeOverride?: string): PushSubscriptionData | null {
  const parsed = scopeRequestSchema.safeParse(raw)
  if (!caller || !service || !parsed.success) {
    return null
  }
  return service.get(caller, scopeOverride ?? parsed.data.scope)
}

async function unsubscribeFor(caller: Caller | null, raw: unknown, scopeOverride?: string): Promise<boolean> {
  const parsed = scopeRequestSchema.safeParse(raw)
  if (!caller || !service || !parsed.success) {
    return false
  }
  return service.unsubscribe(caller, scopeOverride ?? parsed.data.scope)
}

function permissionFor(caller: Caller | null): PushPermissionState {
  if (!caller || !service) {
    return 'denied'
  }
  return service.permissionState(caller)
}

async function handleClick(entry: ShownNotification, action: string): Promise<void> {
  if (!center) {
    return
  }
  const key = clickKey(entry.profileId, entry.scope)
  const state = clicks.get(key) ?? { opened: false, depth: 0 }
  state.depth += 1
  clicks.set(key, state)
  const data: ShownNotificationData = { id: entry.id, title: entry.title, options: entry.options }
  const result = await deliverWorkerEvent(getSession(entry.profileId), entry.scope, {
    type: 'notificationclick',
    notification: data,
    action
  })
  state.depth -= 1
  if (state.depth <= 0) {
    clicks.delete(key)
  }
  center.close(entry.id)
  if (!state.opened || !result.delivered) {
    focusSiteTab(entry.profileId, entry.origin)
  }
}

async function openWindow(profileId: string, scope: string, url: string): Promise<boolean> {
  const state = clicks.get(clickKey(profileId, scope))
  if (!state || !ctxRef) {
    return false
  }
  if (!/^https?:\/\//i.test(url)) {
    return false
  }
  const window = getLastFocusedWindow() ?? getMainWindow()
  if (!window) {
    return false
  }
  state.opened = true
  await runWithWindowContext(window.id, () => ctxRef?.commands.execute('tabs.create', { url, profileId, keepProfile: true }, { source: 'ui' }))
  focusWindowById(window.id)
  return true
}

function focusWindowFor(profileId: string, scope: string, url: string): boolean {
  const state = clicks.get(clickKey(profileId, scope))
  if (!state) {
    return false
  }
  const origin = urlOrigin(url)
  if (!origin || origin !== urlOrigin(scope)) {
    return false
  }
  state.opened = true
  return focusSiteTab(profileId, origin)
}

function attachWorker(worker: ServiceWorkerMain): void {
  if (attachedWorkers.has(worker)) {
    return
  }
  attachedWorkers.add(worker)
  const ipc = worker.ipc
  const callerOf = (event: IpcMainServiceWorkerInvokeEvent): Caller | null => workerCaller(event, worker)
  ipc.handle(PUSH_SUBSCRIBE_CHANNEL, (event, raw: unknown) => subscribeFor(callerOf(event), raw, worker.scope))
  ipc.handle(PUSH_GET_CHANNEL, (event, raw: unknown) => getFor(callerOf(event), raw, worker.scope))
  ipc.handle(PUSH_UNSUBSCRIBE_CHANNEL, (event, raw: unknown) => unsubscribeFor(callerOf(event), raw, worker.scope))
  ipc.handle(PUSH_PERMISSION_CHANNEL, (event) => permissionFor(callerOf(event)))
  ipc.handle(WORKER_SHOW_CHANNEL, (event, raw: unknown) => showFor(callerOf(event), raw, worker.scope))
  ipc.handle(WORKER_NOTIFICATIONS_CHANNEL, (event, raw: unknown) => listFor(callerOf(event), raw, worker.scope))
  ipc.handle(WORKER_CLOSE_CHANNEL, (event, raw: unknown) => closeFor(callerOf(event), raw, worker.scope))
  ipc.handle(WORKER_OPEN_WINDOW_CHANNEL, async (event, raw: unknown) => {
    const caller = callerOf(event)
    const parsed = urlRequestSchema.safeParse(raw)
    if (!caller || !parsed.success) {
      return false
    }
    return openWindow(caller.profileId, worker.scope, parsed.data.url)
  })
  ipc.handle(WORKER_FOCUS_CHANNEL, (event, raw: unknown) => {
    const caller = callerOf(event)
    const parsed = urlRequestSchema.safeParse(raw)
    if (!caller || !parsed.success) {
      return false
    }
    return focusWindowFor(caller.profileId, worker.scope, parsed.data.url)
  })
  ipc.on(WORKER_BADGE_CHANNEL, (event, raw: unknown) => {
    const caller = workerCaller(event, worker)
    const parsed = badgeRequestSchema.safeParse(raw)
    if (caller && parsed.success) {
      setSiteBadge(caller.profileId, caller.origin, parsed.data)
    }
  })
  ipc.on(WORKER_DONE_CHANNEL, (_event, raw: unknown) => {
    const parsed = workerDoneSchema.safeParse(raw)
    if (parsed.success) {
      finishWorkerEvent(parsed.data.id, parsed.data.ok)
    }
  })
}

function watchSession(profileId: string, profileSession: Session): void {
  profileBySession.set(profileSession, profileId)
  try {
    profileSession.registerPreloadScript({
      id: WORKER_PRELOAD_ID,
      type: 'service-worker',
      filePath: mainOutPath('preload', 'webPushWorker.js')
    })
  } catch (error) {
    console.error('[pola] web push preload not registered', error)
  }
  const workers = profileSession.serviceWorkers
  const attach = (versionId: number): void => {
    const worker = workers.getWorkerFromVersionID(versionId)
    if (worker) {
      attachWorker(worker)
    }
  }
  workers.on('running-status-changed', (details) => {
    attach(details.versionId)
  })
  for (const versionId of Object.keys(workers.getAllRunning())) {
    attach(Number(versionId))
  }
}

function forgetOrigin(profileId: string, origin: string): void {
  center?.closeOrigin(profileId, origin)
  void service?.revokeOrigin(profileId, origin)
}

function forgetProfile(profileId: string): void {
  center?.closeProfile(profileId)
  void service?.removeProfile(profileId)
}

export function registerWebPush(ctx: FeatureContext): void {
  ctxRef = ctx
  store = new PushStore(path.join(app.getPath('userData'), 'push.json'), codec)
  const pushStore = store
  center = new NotificationCenter({
    isMac: isMacOS,
    onClick: (entry, action) => {
      void handleClick(entry, action)
    },
    onClose: () => undefined
  })
  if (process.env.POLA_E2E === '1') {
    // The end-to-end suite cannot click a native notification, so it clicks through this hook.
    ;(globalThis as Record<string, unknown>).__polaWebPushE2E = {
      titles: (): string[] => center?.all().map((entry) => entry.title) ?? [],
      click: (title: string, action?: string): boolean => {
        const entry = center?.all().find((candidate) => candidate.title === title)
        if (!entry) {
          return false
        }
        if (action) {
          const index = entry.options.actions.findIndex((candidate) => candidate.action === action)
          entry.native.emit('action', {}, index)
        } else {
          entry.native.emit('click')
        }
        return true
      }
    }
  }
  service = new PushService({
    store: pushStore,
    serverUrl,
    createSocket: (profileId, url) => new net.WebSocket(url, { session: getSession(profileId) }) as unknown as SocketLike,
    permission: (profileId, origin) => storedNotificationDecision(profileId, origin),
    deliver: async (record, data) => {
      const result = await deliverWorkerEvent(getSession(record.profileId), record.scope, { type: 'push', data })
      return result.delivered
    },
    subscriptionChanged: (record) => {
      void deliverWorkerEvent(getSession(record.profileId), record.scope, { type: 'pushsubscriptionchange' })
    }
  })

  ipcMain.handle(PUSH_SUBSCRIBE_CHANNEL, (event, raw: unknown) => subscribeFor(pageCaller(event), raw))
  ipcMain.handle(PUSH_GET_CHANNEL, (event, raw: unknown) => getFor(pageCaller(event), raw))
  ipcMain.handle(PUSH_UNSUBSCRIBE_CHANNEL, (event, raw: unknown) => unsubscribeFor(pageCaller(event), raw))
  ipcMain.handle(PUSH_PERMISSION_CHANNEL, (event) => permissionFor(pageCaller(event)))
  ipcMain.handle(WORKER_SHOW_CHANNEL, (event, raw: unknown) => showFor(pageCaller(event), raw))
  ipcMain.handle(WORKER_NOTIFICATIONS_CHANNEL, (event, raw: unknown) => listFor(pageCaller(event), raw))
  ipcMain.handle(WORKER_CLOSE_CHANNEL, (event, raw: unknown) => closeFor(pageCaller(event), raw))

  ctx.events.on('profile.session-created', (payload) => {
    const data = payload as { profileId: string; session: Session }
    watchSession(data.profileId, data.session)
  })
  ctx.events.on('permission.changed', (payload) => {
    const data = payload as { profileId: string; origin: string; key: string; decision: 'allow' | 'deny' | null }
    if (data.key !== 'notifications' || data.decision === 'allow') {
      return
    }
    // Taking the permission back ends the site's subscriptions and clears what it showed.
    forgetOrigin(data.profileId, data.origin)
  })
  ctx.events.on('profile.deleted', (payload) => {
    const data = payload as { profileId: string }
    forgetProfile(data.profileId)
  })
  ctx.events.on('browsing-data.cleared', (payload) => {
    const data = payload as { profileId: string; origin: string | null }
    if (data.origin) {
      forgetOrigin(data.profileId, data.origin)
      return
    }
    forgetProfile(data.profileId)
  })
}

export function startWebPush(): void {
  if (!store || !service) {
    return
  }
  store.load()
  service.start(new Set(getProfiles().map((profile) => profile.id)))
  resumeListener = () => service?.reconnectAll()
  powerMonitor.on('resume', resumeListener)
}

export function stopWebPush(): void {
  if (resumeListener) {
    powerMonitor.removeListener('resume', resumeListener)
    resumeListener = null
  }
  service?.stop()
}
