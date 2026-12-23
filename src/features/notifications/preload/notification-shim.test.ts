import { beforeEach, describe, expect, it } from 'vitest'
import type { NotificationEvent } from '../shared/contract'
import { installNotificationShim } from './notification-shim'

type Listener = () => void

class FakeNotification {
  static realPermission = 'denied'
  static requests: unknown[] = []
  static get permission(): string {
    return FakeNotification.realPermission
  }
  static refuse = false
  static requestPermission(callback?: (value: string) => void): Promise<string> {
    FakeNotification.requests.push(callback)
    if (FakeNotification.refuse) {
      return Promise.resolve('denied')
    }
    FakeNotification.realPermission = 'granted'
    return Promise.resolve('granted')
  }
  readonly title: string
  readonly options: unknown
  private listeners: Listener[] = []
  constructor(title: string, options?: unknown) {
    this.title = title
    this.options = options
  }
  addEventListener(_name: string, listener: Listener): void {
    this.listeners.push(listener)
  }
  click(): void {
    for (const listener of this.listeners) {
      listener()
    }
  }
}

interface Harness {
  events: NotificationEvent[]
  scope: Record<string, unknown>
  Notification: new (title: string, options?: unknown) => FakeNotification
  active: { isActive: boolean }
  shown: FakeNotification[]
}

function setup(ask: boolean, refuse = false): Harness {
  FakeNotification.refuse = refuse
  FakeNotification.realPermission = 'denied'
  FakeNotification.requests = []
  const shown: FakeNotification[] = []
  const active = { isActive: true }
  class Registration {
    showNotification(): Promise<void> {
      return Promise.resolve()
    }
  }
  const permissions = {
    query(descriptor: { name: string }): Promise<{ state: string }> {
      if (descriptor.name === 'notifications') {
        return Promise.resolve({ state: FakeNotification.realPermission === 'granted' ? 'granted' : 'denied' })
      }
      return Promise.resolve({ state: 'granted' })
    }
  }
  const scope = globalThis as unknown as Record<string, unknown>
  scope.Notification = FakeNotification
  scope.ServiceWorkerRegistration = Registration
  Object.defineProperty(globalThis, 'navigator', {
    value: { userActivation: active, permissions },
    configurable: true,
    writable: true
  })
  const events: NotificationEvent[] = []
  installNotificationShim({ ask }, (event) => {
    events.push(event)
  })
  const Wrapped = scope.Notification as Harness['Notification']
  return { events, scope, Notification: Wrapped, active, shown }
}

describe('installNotificationShim', () => {
  let harness: Harness
  beforeEach(() => {
    harness = setup(true)
  })

  it('reports default instead of denied while the site is still undecided', () => {
    expect((harness.Notification as unknown as { permission: string }).permission).toBe('default')
    FakeNotification.realPermission = 'granted'
    expect((harness.Notification as unknown as { permission: string }).permission).toBe('granted')
  })

  it('keeps denied when the stored decision is not ask', () => {
    const plain = setup(false)
    expect((plain.Notification as unknown as { permission: string }).permission).toBe('denied')
  })

  it('answers permission queries with prompt while undecided', async () => {
    const nav = (globalThis as unknown as { navigator: { permissions: { query(d: unknown): Promise<{ state: string }> } } }).navigator
    const status = await nav.permissions.query({ name: 'notifications' })
    expect(status.state).toBe('prompt')
    const other = await nav.permissions.query({ name: 'geolocation' })
    expect(other.state).toBe('granted')
  })

  it('opens the permission prompt only after a user action', async () => {
    const wrapped = harness.Notification as unknown as { requestPermission(cb?: unknown): Promise<string> }
    harness.active.isActive = false
    await expect(wrapped.requestPermission()).resolves.toBe('default')
    expect(FakeNotification.requests).toHaveLength(0)
    harness.active.isActive = true
    await expect(wrapped.requestPermission()).resolves.toBe('granted')
    expect(FakeNotification.requests).toHaveLength(1)
  })

  it('stops reporting default after the site is refused', async () => {
    const refused = setup(true, true)
    const wrapped = refused.Notification as unknown as { requestPermission(): Promise<string>; permission: string }
    expect(wrapped.permission).toBe('default')
    await expect(wrapped.requestPermission()).resolves.toBe('denied')
    expect(wrapped.permission).toBe('denied')
  })

  it('reports shown notifications only while permission is granted', () => {
    FakeNotification.realPermission = 'default'
    new harness.Notification('Hi')
    expect(harness.events).toEqual([])
    FakeNotification.realPermission = 'granted'
    new harness.Notification('Hi', { tag: 'chat' })
    expect(harness.events).toEqual([{ kind: 'shown', tag: 'chat' }])
  })

  it('reports clicks and keeps instances usable', () => {
    FakeNotification.realPermission = 'granted'
    const instance = new harness.Notification('Hi')
    expect(instance).toBeInstanceOf(FakeNotification)
    expect(instance.title).toBe('Hi')
    ;(instance as unknown as { click(): void }).click()
    expect(harness.events).toEqual([{ kind: 'shown', tag: '' }, { kind: 'click' }])
  })

  it('requires the new operator', () => {
    const wrapped = harness.Notification as unknown as (title: string) => unknown
    expect(() => wrapped('Hi')).toThrow(TypeError)
  })

  it('turns showNotification into a notification without actions', async () => {
    FakeNotification.realPermission = 'granted'
    const registration = new (harness.scope.ServiceWorkerRegistration as new () => {
      showNotification(title: string, options?: unknown): Promise<void>
      getNotifications(): Promise<unknown[]>
    })()
    await expect(registration.showNotification('Hi', { tag: 'a', actions: [{ action: 'x' }], body: 'b' })).resolves.toBeUndefined()
    expect(harness.events).toEqual([{ kind: 'shown', tag: 'a' }])
    await expect(registration.getNotifications()).resolves.toEqual([])
  })
})
