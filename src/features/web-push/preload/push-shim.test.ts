import { beforeEach, describe, expect, it } from 'vitest'
import type { PushSubscriptionData } from '../shared/contract'
import { dispatchWorkerEvent } from './dispatch'
import { installPushApis, type PushBridge } from './push-shim'

class FakeEvent {
  constructor(readonly type: string) {}
}

function fakeScope(mode: 'page' | 'worker'): Record<string, unknown> {
  class PushManager {}
  class PushSubscription {}
  class ServiceWorkerRegistration {
    scope = 'https://example.com/'
    unregistered = 0
    unregister(): Promise<boolean> {
      this.unregistered += 1
      return Promise.resolve(true)
    }
  }
  class Clients {}
  class WindowClient {
    url = 'https://example.com/chat'
  }
  const scope: Record<string, unknown> = {
    PushManager,
    PushSubscription,
    ServiceWorkerRegistration,
    location: { protocol: 'https:', href: 'https://example.com/sw.js' },
    Notification: class {
      static requestPermission = (): Promise<string> => Promise.resolve('granted')
    }
  }
  if (mode === 'worker') {
    scope.navigator = {}
    scope.Clients = Clients
    scope.WindowClient = WindowClient
    scope.ExtendableEvent = FakeEvent
    const listeners: Record<string, ((event: unknown) => void)[]> = {}
    scope.addEventListener = (name: string, listener: (event: unknown) => void) => {
      listeners[name] = [...(listeners[name] ?? []), listener]
    }
    scope.dispatchEvent = (event: FakeEvent) => {
      for (const listener of listeners[event.type] ?? []) {
        listener(event)
      }
    }
  }
  return scope
}

const subscriptionData: PushSubscriptionData = {
  endpoint: 'https://push.example/e/1',
  p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  applicationServerKey: 'AQAB'
}

interface Calls {
  subscribe: unknown[]
  unsubscribe: unknown[]
  shown: unknown[]
  opened: unknown[]
  closed: unknown[]
  badges: unknown[]
}

function makeBridge(overrides: Partial<PushBridge> = {}): { bridge: PushBridge; calls: Calls } {
  const calls: Calls = { subscribe: [], unsubscribe: [], shown: [], opened: [], closed: [], badges: [] }
  const bridge: PushBridge = {
    subscribe: (request) => {
      calls.subscribe.push(request)
      return Promise.resolve({ ok: true, subscription: subscriptionData })
    },
    get: () => Promise.resolve(subscriptionData),
    unsubscribe: (request) => {
      calls.unsubscribe.push(request)
      return Promise.resolve(true)
    },
    permission: () => Promise.resolve('granted'),
    show: (request) => {
      calls.shown.push(request)
      return Promise.resolve(true)
    },
    notifications: () =>
      Promise.resolve([
        {
          id: 'n1',
          title: 'Hi',
          options: {
            body: 'b', tag: 't', icon: '', badge: '', image: '', silent: null, requireInteraction: false, renotify: false,
            dir: 'auto', lang: '', timestamp: 1, data: '{"a":1}', actions: []
          }
        }
      ]),
    close: (request) => {
      calls.closed.push(request)
    },
    badge: (request) => {
      calls.badges.push(request)
    },
    openWindow: (request) => {
      calls.opened.push(request)
      return Promise.resolve(true)
    },
    focus: () => Promise.resolve(true),
    ...overrides
  }
  return { bridge, calls }
}

function install(mode: 'page' | 'worker', overrides: Partial<PushBridge> = {}): { scope: Record<string, unknown>; calls: Calls } {
  const scope = fakeScope(mode)
  for (const [key, value] of Object.entries(scope)) {
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true })
  }
  const { bridge, calls } = makeBridge(overrides)
  installPushApis(bridge, mode)
  return { scope, calls }
}

type Registration = {
  scope: string
  pushManager: {
    subscribe(options?: unknown): Promise<Record<string, unknown>>
    getSubscription(): Promise<Record<string, unknown> | null>
    permissionState(): Promise<string>
  }
  showNotification(title?: string, options?: unknown): Promise<void>
  getNotifications(filter?: unknown): Promise<Record<string, unknown>[]>
  unregister(): Promise<boolean>
  unregistered: number
}

function registration(scope: Record<string, unknown>): Registration {
  return new (scope.ServiceWorkerRegistration as new () => Registration)()
}

describe('installPushApis (page)', () => {
  let scope: Record<string, unknown>
  let calls: Calls
  beforeEach(() => {
    ;({ scope, calls } = install('page'))
  })

  it('shows notifications of its registration through the main process', async () => {
    await registration(scope).showNotification('From page', { tag: 'p' })
    expect(calls.shown).toEqual([
      { title: 'From page', scope: 'https://example.com/', options: expect.objectContaining({ tag: 'p' }) }
    ])
    expect(scope.__polaMakeNotification).toBeUndefined()
  })

  it('subscribes with userVisibleOnly and builds a subscription', async () => {
    const reg = registration(scope)
    expect(reg.pushManager).toBeInstanceOf(scope.PushManager as new () => object)
    expect(reg.pushManager).toBe(reg.pushManager)
    const subscription = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: 'AQAB' })
    expect(subscription).toBeInstanceOf(scope.PushSubscription as new () => object)
    expect(subscription.endpoint).toBe(subscriptionData.endpoint)
    expect(subscription.expirationTime).toBeNull()
    expect(calls.subscribe).toEqual([{ scope: 'https://example.com/', userVisibleOnly: true, applicationServerKey: 'AQAB' }])
    expect((subscription.toJSON as () => unknown)()).toEqual({
      endpoint: subscriptionData.endpoint,
      expirationTime: null,
      keys: { p256dh: subscriptionData.p256dh, auth: subscriptionData.auth }
    })
    const key = (subscription.getKey as (name: string) => ArrayBuffer)('p256dh')
    expect(new Uint8Array(key)).toHaveLength(65)
    expect((subscription.getKey as (name: string) => unknown)('other')).toBeNull()
  })

  it('accepts a binary application server key', async () => {
    const reg = registration(scope)
    await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: new Uint8Array([1, 0, 1]) })
    expect(calls.subscribe[0]).toMatchObject({ applicationServerKey: 'AQAB' })
  })

  it('rejects without userVisibleOnly', async () => {
    const reg = registration(scope)
    await expect(reg.pushManager.subscribe({ applicationServerKey: 'AQAB' })).rejects.toMatchObject({ name: 'NotSupportedError' })
    expect(calls.subscribe).toEqual([])
  })

  it('returns the existing subscription and unsubscribes', async () => {
    const reg = registration(scope)
    const subscription = await reg.pushManager.getSubscription()
    expect(subscription?.endpoint).toBe(subscriptionData.endpoint)
    await expect((subscription?.unsubscribe as () => Promise<boolean>)()).resolves.toBe(true)
    expect(calls.unsubscribe).toEqual([{ scope: 'https://example.com/' }])
  })

  it('drops the subscription when the registration is unregistered', async () => {
    const reg = registration(scope)
    await reg.unregister()
    expect(calls.unsubscribe).toEqual([{ scope: 'https://example.com/' }])
    expect(reg.unregistered).toBe(1)
  })
})

describe('installPushApis permissions and failures', () => {
  it('asks for the permission first when it is still open, and fails when refused', async () => {
    const { scope } = install('page', { permission: () => Promise.resolve('prompt') })
    ;(scope.Notification as { requestPermission: () => Promise<string> }).requestPermission = () => Promise.resolve('default')
    Object.defineProperty(globalThis, 'Notification', { value: scope.Notification, configurable: true, writable: true })
    const reg = registration(scope)
    await expect(reg.pushManager.subscribe({ userVisibleOnly: true })).rejects.toMatchObject({ name: 'NotAllowedError' })
  })

  it('fails when the permission is denied', async () => {
    const { scope } = install('page', { permission: () => Promise.resolve('denied') })
    await expect(registration(scope).pushManager.subscribe({ userVisibleOnly: true })).rejects.toMatchObject({ name: 'NotAllowedError' })
  })

  it('maps service errors to DOM exceptions', async () => {
    for (const [error, name] of [
      ['permission-denied', 'NotAllowedError'],
      ['not-supported', 'NotSupportedError'],
      ['invalid', 'InvalidStateError'],
      ['unavailable', 'AbortError']
    ] as const) {
      const { scope } = install('page', { subscribe: () => Promise.resolve({ ok: false, error }) })
      await expect(registration(scope).pushManager.subscribe({ userVisibleOnly: true })).rejects.toMatchObject({ name })
    }
  })

  it('does nothing outside http and https', () => {
    const scope = fakeScope('page')
    scope.location = { protocol: 'chrome-extension:', href: 'chrome-extension://x/sw.js' }
    for (const [key, value] of Object.entries(scope)) {
      Object.defineProperty(globalThis, key, { value, configurable: true, writable: true })
    }
    installPushApis(makeBridge().bridge, 'worker')
    expect(registration(scope).pushManager).toBeUndefined()
  })
})

describe('installPushApis (worker)', () => {
  let scope: Record<string, unknown>
  let calls: Calls
  beforeEach(() => {
    ;({ scope, calls } = install('worker'))
  })

  it('shows notifications with serializable options', async () => {
    await registration(scope).showNotification('Hello', {
      body: 'World',
      tag: 'a',
      icon: '/icon.png',
      data: { id: 7 },
      actions: [{ action: 'open', title: 'Open' }]
    })
    expect(calls.shown).toEqual([
      {
        title: 'Hello',
        scope: 'https://example.com/',
        options: expect.objectContaining({
          body: 'World',
          tag: 'a',
          icon: 'https://example.com/icon.png',
          data: '{"id":7}',
          actions: [{ action: 'open', title: 'Open' }]
        })
      }
    ])
  })

  it('sets the badge of the site from a worker', async () => {
    const navigatorLike = scope.navigator as { setAppBadge(count?: number): Promise<void>; clearAppBadge(): Promise<void> }
    await navigatorLike.setAppBadge(4)
    await navigatorLike.setAppBadge()
    await navigatorLike.setAppBadge(0)
    await navigatorLike.clearAppBadge()
    expect(calls.badges).toEqual([{ kind: 'set', count: 4 }, { kind: 'set', count: null }, { kind: 'clear' }, { kind: 'clear' }])
  })

  it('rejects when the main process refuses the notification', async () => {
    const refused = install('worker', { show: () => Promise.resolve(false) })
    await expect(registration(refused.scope).showNotification('Hello')).rejects.toBeInstanceOf(TypeError)
  })

  it('lists and closes notifications', async () => {
    const [notification] = await registration(scope).getNotifications({ tag: 't' })
    expect(notification.title).toBe('Hi')
    expect(notification.data).toEqual({ a: 1 })
    ;(notification.close as () => void)()
    expect(calls.closed).toEqual([{ id: 'n1' }])
  })

  it('opens windows through the main process', async () => {
    const clients = new (scope.Clients as new () => { openWindow(url: string): Promise<unknown> })()
    await expect(clients.openWindow('/inbox')).resolves.toBeNull()
    expect(calls.opened).toEqual([{ url: 'https://example.com/inbox' }])
  })

  it('subscribes without a user action when the permission is already granted', async () => {
    await registration(scope).pushManager.subscribe({ userVisibleOnly: true })
    expect(calls.subscribe).toHaveLength(1)
  })
})

describe('dispatchWorkerEvent', () => {
  beforeEach(() => {
    install('worker')
  })

  function run(message: Parameters<typeof dispatchWorkerEvent>[0]): Promise<{ ok: boolean }> {
    return new Promise((resolve) => {
      dispatchWorkerEvent(message, resolve)
    })
  }

  it('delivers push data and waits for waitUntil', async () => {
    const seen: string[] = []
    ;(globalThis as unknown as { addEventListener(name: string, fn: (event: Record<string, unknown>) => void): void }).addEventListener(
      'push',
      (event) => {
        const data = event.data as { text(): string; json(): unknown; arrayBuffer(): ArrayBuffer }
        seen.push(data.text(), JSON.stringify(data.json()), String(data.arrayBuffer().byteLength))
        ;(event.waitUntil as (promise: Promise<void>) => void)(new Promise((resolve) => setTimeout(resolve, 20)).then(() => {
          seen.push('done')
        }))
      }
    )
    const result = await run({ id: '1', type: 'push', data: new TextEncoder().encode('{"a":1}') })
    expect(result.ok).toBe(true)
    expect(seen).toEqual(['{"a":1}', '{"a":1}', '7', 'done'])
  })

  it('has no data for an empty push', async () => {
    let data: unknown = 'unset'
    ;(globalThis as unknown as { addEventListener(name: string, fn: (event: Record<string, unknown>) => void): void }).addEventListener(
      'push',
      (event) => {
        data = event.data
      }
    )
    expect((await run({ id: '2', type: 'push', data: null })).ok).toBe(true)
    expect(data).toBeNull()
  })

  it('reports a rejected waitUntil promise', async () => {
    ;(globalThis as unknown as { addEventListener(name: string, fn: (event: Record<string, unknown>) => void): void }).addEventListener(
      'push',
      (event) => {
        ;(event.waitUntil as (promise: Promise<void>) => void)(Promise.reject(new Error('boom')))
      }
    )
    expect((await run({ id: '3', type: 'push', data: null })).ok).toBe(false)
  })

  it('delivers notification clicks with the notification and action', async () => {
    let received: Record<string, unknown> = {}
    ;(globalThis as unknown as { addEventListener(name: string, fn: (event: Record<string, unknown>) => void): void }).addEventListener(
      'notificationclick',
      (event) => {
        received = { action: event.action, title: (event.notification as { title: string }).title }
      }
    )
    await run({
      id: '4',
      type: 'notificationclick',
      action: 'open',
      notification: {
        id: 'n1',
        title: 'Hi',
        options: {
          body: '', tag: '', icon: '', badge: '', image: '', silent: null, requireInteraction: false, renotify: false,
          dir: 'auto', lang: '', timestamp: 0, data: null, actions: []
        }
      }
    })
    expect(received).toEqual({ action: 'open', title: 'Hi' })
  })
})
