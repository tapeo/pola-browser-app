import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SocketLike } from './autopush'
import { encryptAes128gcm, fromBase64Url, toBase64Url } from './crypto'
import { PushService, type ServiceDeps } from './service'
import { PushStore, type SecretCodec, type StoredSubscription } from './store'

const codec: SecretCodec = {
  encrypt: (plain) => `x:${plain}`,
  decrypt: (blob) => (blob.startsWith('x:') ? blob.slice(2) : null)
}

class ServerSocket implements SocketLike {
  readyState = 1
  sent: Record<string, unknown>[] = []
  private listeners: Record<string, ((event: never) => void)[]> = {}
  constructor(private readonly handler: (socket: ServerSocket, message: Record<string, unknown>) => void) {
    queueMicrotask(() => this.emit('open', {}))
  }
  addEventListener(type: string, listener: (event: never) => void): void {
    this.listeners[type] = [...(this.listeners[type] ?? []), listener]
  }
  send(data: string): void {
    if (data === '{}') {
      return
    }
    const message = JSON.parse(data) as Record<string, unknown>
    this.sent.push(message)
    queueMicrotask(() => this.handler(this, message))
  }
  close(): void {
    this.readyState = 3
    this.emit('close', {})
  }
  receive(message: unknown): void {
    this.emit('message', { data: JSON.stringify(message) })
  }
  private emit(type: string, event: unknown): void {
    for (const listener of this.listeners[type] ?? []) {
      listener(event as never)
    }
  }
}

interface Harness {
  service: PushService
  store: PushStore
  sockets: ServerSocket[]
  delivered: { record: StoredSubscription; data: Buffer | null }[]
  changed: StoredSubscription[]
  state: { permission: 'allow' | 'deny' | null; alive: boolean; uaid: string }
}

let dir: string

function harness(): Harness {
  const store = new PushStore(path.join(dir, 'push.json'), codec)
  const sockets: ServerSocket[] = []
  const state: Harness['state'] = { permission: 'allow', alive: true, uaid: 'uaid-1' }
  const delivered: Harness['delivered'] = []
  const changed: StoredSubscription[] = []
  const deps: ServiceDeps = {
    store,
    serverUrl: () => 'wss://push.example/',
    createSocket: () => {
      const socket = new ServerSocket((self, message) => {
        if (message.messageType === 'hello') {
          self.receive({ messageType: 'hello', uaid: state.uaid, status: 200 })
        }
        if (message.messageType === 'register') {
          self.receive({
            messageType: 'register',
            channelID: message.channelID,
            status: 200,
            pushEndpoint: `https://push.example/e/${String(message.channelID)}`
          })
        }
        if (message.messageType === 'unregister') {
          self.receive({ messageType: 'unregister', channelID: message.channelID, status: 200 })
        }
      })
      sockets.push(socket)
      return socket
    },
    permission: () => state.permission,
    deliver: async (record, data) => {
      delivered.push({ record, data })
      return state.alive
    },
    subscriptionChanged: (record) => {
      changed.push(record)
    }
  }
  return { service: new PushService(deps), store, sockets, delivered, changed, state }
}

const caller = { profileId: 'p1', origin: 'https://example.com' }
const request = { scope: 'https://example.com/', userVisibleOnly: true, applicationServerKey: 'KEY' }

describe('PushService', () => {
  let h: Harness
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-push-service-'))
    h = harness()
  })
  afterEach(() => {
    h.service.stop()
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('subscribes, stores and returns the same subscription again', async () => {
    const result = await h.service.subscribe(caller, request)
    expect(result.ok).toBe(true)
    if (!result.ok) {
      return
    }
    expect(result.subscription.endpoint).toMatch(/^https:\/\/push\.example\/e\//)
    expect(result.subscription.applicationServerKey).toBe('KEY')
    expect(fromBase64Url(result.subscription.p256dh)).toHaveLength(65)
    expect(fromBase64Url(result.subscription.auth)).toHaveLength(16)
    expect(h.service.get(caller, request.scope)).toEqual(result.subscription)
    const again = await h.service.subscribe(caller, request)
    expect(again).toEqual(result)
    const registers = h.sockets[0].sent.filter((message) => message.messageType === 'register')
    expect(registers).toHaveLength(1)
    expect(registers[0].key).toBe('KEY')
  })

  it('refuses without permission, without userVisibleOnly, in private profiles and for other origins', async () => {
    h.state.permission = null
    expect(await h.service.subscribe(caller, request)).toEqual({ ok: false, error: 'permission-denied' })
    h.state.permission = 'allow'
    expect(await h.service.subscribe(caller, { ...request, userVisibleOnly: false })).toEqual({ ok: false, error: 'not-supported' })
    expect(await h.service.subscribe({ ...caller, profileId: 'private' }, request)).toEqual({ ok: false, error: 'not-supported' })
    expect(await h.service.subscribe(caller, { ...request, scope: 'https://other.example/' })).toEqual({ ok: false, error: 'invalid' })
  })

  it('refuses a subscription with a different application server key', async () => {
    await h.service.subscribe(caller, request)
    expect(await h.service.subscribe(caller, { ...request, applicationServerKey: 'OTHER' })).toEqual({ ok: false, error: 'invalid' })
  })

  it('maps the stored decision to a permission state', () => {
    expect(h.service.permissionState(caller)).toBe('granted')
    h.state.permission = 'deny'
    expect(h.service.permissionState(caller)).toBe('denied')
    h.state.permission = null
    expect(h.service.permissionState(caller)).toBe('prompt')
  })

  it('decrypts a push and hands it to the service worker', async () => {
    const result = await h.service.subscribe(caller, request)
    if (!result.ok) {
      throw new Error('subscribe failed')
    }
    const record = h.store.list()[0]
    const message = encryptAes128gcm(
      Buffer.from('hello'),
      fromBase64Url(result.subscription.p256dh),
      fromBase64Url(result.subscription.auth)
    )
    h.sockets[0].receive({
      messageType: 'notification',
      channelID: record.channelId,
      version: 'v1',
      data: toBase64Url(message),
      headers: { encoding: 'aes128gcm' }
    })
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(h.delivered).toHaveLength(1)
    expect(h.delivered[0].data?.toString('utf8')).toBe('hello')
    const ack = h.sockets[0].sent.find((entry) => entry.messageType === 'ack')
    expect(ack).toEqual({ messageType: 'ack', updates: [{ channelID: record.channelId, version: 'v1', code: 100 }] })
  })

  it('delivers an empty push without data', async () => {
    await h.service.subscribe(caller, request)
    const record = h.store.list()[0]
    h.sockets[0].receive({ messageType: 'notification', channelID: record.channelId, version: 'v1' })
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(h.delivered[0].data).toBeNull()
  })

  it('drops garbage, revoked permissions and dead workers', async () => {
    await h.service.subscribe(caller, request)
    const record = h.store.list()[0]
    h.sockets[0].receive({ messageType: 'notification', channelID: record.channelId, version: 'v1', data: 'AAAA' })
    h.state.permission = null
    h.sockets[0].receive({ messageType: 'notification', channelID: record.channelId, version: 'v2' })
    h.sockets[0].receive({ messageType: 'notification', channelID: 'unknown', version: 'v3' })
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(h.delivered).toHaveLength(0)
    const codes = h.sockets[0].sent.filter((entry) => entry.messageType === 'ack').map((entry) => (entry.updates as { code: number }[])[0].code)
    expect(codes).toEqual([101, 101, 101])

    h.state.permission = 'allow'
    h.state.alive = false
    h.sockets[0].receive({ messageType: 'notification', channelID: record.channelId, version: 'v4' })
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(h.store.list()).toEqual([])
  })

  it('unsubscribes locally and on the server', async () => {
    await h.service.subscribe(caller, request)
    expect(await h.service.unsubscribe(caller, request.scope)).toBe(true)
    expect(h.service.get(caller, request.scope)).toBeNull()
    expect(h.sockets[0].sent.some((entry) => entry.messageType === 'unregister')).toBe(true)
    expect(await h.service.unsubscribe(caller, request.scope)).toBe(false)
  })

  it('revokes every subscription of an origin', async () => {
    await h.service.subscribe(caller, request)
    await h.service.subscribe(caller, { ...request, scope: 'https://example.com/app/' })
    await h.service.subscribe({ ...caller, origin: 'https://other.example' }, { ...request, scope: 'https://other.example/' })
    await h.service.revokeOrigin('p1', 'https://example.com')
    expect(h.store.list().map((record) => record.origin)).toEqual(['https://other.example'])
  })

  it('tells the workers when the server forgets the device', async () => {
    await h.service.subscribe(caller, request)
    h.state.uaid = 'uaid-2'
    h.sockets[0].close()
    await new Promise((resolve) => setTimeout(resolve, 1100))
    h.sockets[1].receive({ messageType: 'hello', uaid: 'uaid-2', status: 200 })
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(h.changed).toHaveLength(1)
    expect(h.store.list()).toEqual([])
  })

  it('removes subscriptions of unknown profiles at start', async () => {
    await h.service.subscribe(caller, request)
    h.service.stop()
    h.service.start(new Set(['other']))
    expect(h.store.list()).toEqual([])
  })
})
