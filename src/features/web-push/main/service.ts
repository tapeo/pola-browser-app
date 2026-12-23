import { randomUUID } from 'node:crypto'
import { isPrivateProfileId } from '@/shared/common/profiles'
import { urlOrigin } from '@/shared/common/url'
import type { PushPermissionState, PushSubscriptionData, SubscribeRequest, SubscribeResult } from '../shared/contract'
import { ACK_DROP, ACK_SUCCESS, AutopushClient, type PushNotificationMessage, type SocketLike } from './autopush'
import { debugPush } from './debug'
import { decryptPushData, fromBase64Url, generatePushKeys, toBase64Url, type PushKeys } from './crypto'
import type { PushStore, StoredSubscription } from './store'

export interface ServiceDeps {
  store: PushStore
  // Empty when Web Push is not configured in this build.
  serverUrl(): string
  createSocket(profileId: string, url: string): SocketLike
  permission(profileId: string, origin: string): 'allow' | 'deny' | null
  // Hands a message to the service worker of the subscription. False when the worker is gone.
  deliver(subscription: StoredSubscription, data: Buffer | null): Promise<boolean>
  // Tells the service worker that its subscription is gone.
  subscriptionChanged(subscription: StoredSubscription): void
}

export interface Caller {
  profileId: string
  origin: string
}

export class PushService {
  private clients = new Map<string, AutopushClient>()

  constructor(private readonly deps: ServiceDeps) {}

  isEnabled(): boolean {
    return this.deps.serverUrl() !== ''
  }

  permissionState(caller: Caller): PushPermissionState {
    const decision = this.deps.permission(caller.profileId, caller.origin)
    if (decision === 'allow') {
      return 'granted'
    }
    if (decision === 'deny') {
      return 'denied'
    }
    return 'prompt'
  }

  async subscribe(caller: Caller, request: SubscribeRequest): Promise<SubscribeResult> {
    if (!this.isEnabled() || isPrivateProfileId(caller.profileId)) {
      debugPush('subscribe refused:', this.isEnabled() ? 'private profile' : 'no push server configured')
      return { ok: false, error: 'not-supported' }
    }
    if (!request.userVisibleOnly) {
      debugPush('subscribe refused: userVisibleOnly is not true')
      return { ok: false, error: 'not-supported' }
    }
    if (urlOrigin(request.scope) !== caller.origin) {
      return { ok: false, error: 'invalid' }
    }
    if (this.deps.permission(caller.profileId, caller.origin) !== 'allow') {
      return { ok: false, error: 'permission-denied' }
    }
    const existing = this.deps.store.find(caller.profileId, request.scope)
    if (existing) {
      if (existing.applicationServerKey === request.applicationServerKey) {
        return { ok: true, subscription: this.describe(existing) }
      }
      return { ok: false, error: 'invalid' }
    }
    const keys = generatePushKeys()
    const channelId = randomUUID()
    let endpoint: string
    try {
      endpoint = await this.client(caller.profileId).register(channelId, request.applicationServerKey)
    } catch {
      return { ok: false, error: 'unavailable' }
    }
    const record: StoredSubscription = {
      channelId,
      profileId: caller.profileId,
      scope: request.scope,
      origin: caller.origin,
      endpoint,
      applicationServerKey: request.applicationServerKey,
      publicKey: toBase64Url(keys.publicKey),
      secret: this.deps.store.seal({ privateKey: toBase64Url(keys.privateKey), auth: toBase64Url(keys.auth) }),
      createdAt: Date.now()
    }
    this.deps.store.upsert(record)
    return { ok: true, subscription: this.describe(record) }
  }

  get(caller: Caller, scope: string): PushSubscriptionData | null {
    if (urlOrigin(scope) !== caller.origin) {
      return null
    }
    const record = this.deps.store.find(caller.profileId, scope)
    if (!record) {
      return null
    }
    return this.describe(record)
  }

  async unsubscribe(caller: Caller, scope: string): Promise<boolean> {
    if (urlOrigin(scope) !== caller.origin) {
      return false
    }
    const record = this.deps.store.find(caller.profileId, scope)
    if (!record) {
      return false
    }
    await this.drop(record)
    return true
  }

  // Forgets a subscription locally and, when possible, on the server.
  async drop(record: StoredSubscription): Promise<void> {
    this.deps.store.remove(record.profileId, record.channelId)
    const client = this.clients.get(record.profileId)
    if (client) {
      try {
        await client.unregister(record.channelId)
      } catch {
        // The server forgets idle channels by itself.
      }
    }
    if (this.deps.store.forProfile(record.profileId).length === 0) {
      this.stopClient(record.profileId)
    }
  }

  async revokeOrigin(profileId: string, origin: string): Promise<void> {
    for (const record of this.deps.store.forProfile(profileId)) {
      if (record.origin === origin) {
        await this.drop(record)
      }
    }
  }

  async removeProfile(profileId: string): Promise<void> {
    this.stopClient(profileId)
    this.deps.store.removeProfile(profileId)
  }

  // Opens a connection for every profile that still holds subscriptions.
  start(knownProfiles: Set<string>): void {
    if (!this.isEnabled()) {
      return
    }
    for (const profileId of this.deps.store.profileIds()) {
      if (!knownProfiles.has(profileId)) {
        this.deps.store.removeProfile(profileId)
        continue
      }
      this.client(profileId)
    }
  }

  reconnectAll(): void {
    for (const client of this.clients.values()) {
      client.reconnectNow()
    }
  }

  stop(): void {
    for (const client of this.clients.values()) {
      client.stop()
    }
    this.clients.clear()
  }

  private describe(record: StoredSubscription): PushSubscriptionData {
    const secret = this.deps.store.open(record)
    return {
      endpoint: record.endpoint,
      p256dh: record.publicKey,
      auth: secret ? secret.auth : '',
      applicationServerKey: record.applicationServerKey
    }
  }

  private stopClient(profileId: string): void {
    const client = this.clients.get(profileId)
    if (client) {
      client.stop()
      this.clients.delete(profileId)
    }
  }

  private client(profileId: string): AutopushClient {
    const existing = this.clients.get(profileId)
    if (existing) {
      return existing
    }
    const url = this.deps.serverUrl()
    const client = new AutopushClient({
      url,
      createSocket: (target) => this.deps.createSocket(profileId, target),
      getUaid: () => this.deps.store.uaid(profileId, url),
      setUaid: (uaid) => this.deps.store.setUaid(profileId, url, uaid),
      getChannels: () => this.deps.store.forProfile(profileId).map((record) => record.channelId),
      onSubscriptionsLost: () => {
        const lost = this.deps.store.forProfile(profileId)
        this.deps.store.clearSubscriptions(profileId)
        for (const record of lost) {
          this.deps.subscriptionChanged(record)
        }
      },
      onNotification: (message) => this.handleNotification(profileId, message)
    })
    this.clients.set(profileId, client)
    client.start()
    return client
  }

  private async handleNotification(profileId: string, message: PushNotificationMessage): Promise<number> {
    debugPush('notification', message.channelId, 'data', message.data ? message.data.length : 0, JSON.stringify(message.headers ?? {}))
    const record = this.deps.store.findChannel(profileId, message.channelId)
    if (!record) {
      debugPush('unknown channel')
      // A channel this device no longer holds: tell the server to forget it.
      return ACK_DROP
    }
    if (this.deps.permission(profileId, record.origin) !== 'allow') {
      debugPush('permission not allowed')
      return ACK_DROP
    }
    let data: Buffer | null = null
    if (message.data) {
      const secret = this.deps.store.open(record)
      if (!secret) {
        return ACK_DROP
      }
      const keys: PushKeys = {
        privateKey: fromBase64Url(secret.privateKey),
        publicKey: fromBase64Url(record.publicKey),
        auth: fromBase64Url(secret.auth)
      }
      try {
        data = decryptPushData(message.data, message.headers, keys)
      } catch (error) {
        debugPush('decrypt failed', String(error))
        return ACK_DROP
      }
    }
    const delivered = await this.deps.deliver(record, data)
    debugPush('delivered', delivered)
    if (!delivered) {
      // The service worker no longer exists: the subscription is dead.
      await this.drop(record)
      return ACK_DROP
    }
    return ACK_SUCCESS
  }
}
