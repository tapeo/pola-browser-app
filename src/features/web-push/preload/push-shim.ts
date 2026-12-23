import type {
  BadgeRequest,
  PushNotificationOptions,
  PushPermissionState,
  PushSubscriptionData,
  ShownNotificationData,
  SubscribeRequest,
  SubscribeResult
} from '../shared/contract'

export interface PushBridge {
  subscribe(request: SubscribeRequest): Promise<SubscribeResult>
  get(request: { scope: string }): Promise<PushSubscriptionData | null>
  unsubscribe(request: { scope: string }): Promise<boolean>
  permission(): Promise<PushPermissionState>
  show(request: { title: string; options: PushNotificationOptions; scope: string }): Promise<boolean>
  notifications(request: { tag: string; scope: string }): Promise<ShownNotificationData[]>
  close(request: { id: string }): void
  // Service worker only.
  badge(request: BadgeRequest): void
  openWindow(request: { url: string }): Promise<boolean>
  focus(request: { url: string }): Promise<boolean>
}

// Runs in the page's or the service worker's main world through contextBridge.executeInMainWorld,
// so the function is serialized: it must not reference anything outside its own body.
//
// Electron has no push service: PushManager rejects every subscription and a service worker's
// showNotification() shows nothing. This replaces both with versions backed by the main process.
export function installPushApis(bridge: PushBridge, mode: 'page' | 'worker'): void {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scope = globalThis as any
  if (typeof scope.PushManager !== 'function' || typeof scope.ServiceWorkerRegistration !== 'function') {
    return
  }
  const protocol = scope.location && scope.location.protocol
  if (protocol !== 'https:' && protocol !== 'http:') {
    return
  }
  const registrationPrototype = scope.ServiceWorkerRegistration.prototype
  const managerPrototype = scope.PushManager.prototype
  const subscriptionPrototype = scope.PushSubscription ? scope.PushSubscription.prototype : Object.prototype

  function fail(name: string, message: string): Promise<never> {
    return Promise.reject(new DOMException(message, name))
  }

  function define(target: object, name: string, value: unknown, writable = false): void {
    Object.defineProperty(target, name, { value, configurable: true, enumerable: true, writable })
  }

  function toBuffer(base64Url: string): ArrayBuffer {
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/')
    const text = atob(base64 + '==='.slice((base64.length + 3) % 4))
    const bytes = new Uint8Array(text.length)
    for (let index = 0; index < text.length; index += 1) {
      bytes[index] = text.charCodeAt(index)
    }
    return bytes.buffer
  }

  function toBase64Url(source: unknown): string | null {
    let bytes: Uint8Array
    if (source instanceof ArrayBuffer) {
      bytes = new Uint8Array(source)
    } else if (ArrayBuffer.isView(source)) {
      bytes = new Uint8Array(source.buffer, source.byteOffset, source.byteLength)
    } else {
      return null
    }
    let text = ''
    for (let index = 0; index < bytes.length; index += 1) {
      text += String.fromCharCode(bytes[index])
    }
    return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  }

  function makeSubscription(data: PushSubscriptionData, registrationScope: string): unknown {
    const subscription = Object.create(subscriptionPrototype)
    const keyBuffer = data.applicationServerKey ? toBuffer(data.applicationServerKey) : null
    const options = Object.create(scope.PushSubscriptionOptions ? scope.PushSubscriptionOptions.prototype : Object.prototype)
    define(options, 'userVisibleOnly', true)
    define(options, 'applicationServerKey', keyBuffer)
    define(subscription, 'endpoint', data.endpoint)
    define(subscription, 'expirationTime', null)
    define(subscription, 'options', options)
    define(subscription, 'getKey', function getKey(name: unknown): ArrayBuffer | null {
      if (name === 'p256dh') {
        return toBuffer(data.p256dh)
      }
      if (name === 'auth') {
        return toBuffer(data.auth)
      }
      return null
    })
    define(subscription, 'toJSON', function toJSON(): unknown {
      return { endpoint: data.endpoint, expirationTime: null, keys: { p256dh: data.p256dh, auth: data.auth } }
    })
    define(subscription, 'unsubscribe', function unsubscribe(): Promise<boolean> {
      return bridge.unsubscribe({ scope: registrationScope })
    })
    return subscription
  }

  const managers = new WeakMap<object, object>()

  function makeManager(registration: { scope: string }): object {
    const manager = Object.create(managerPrototype)
    define(manager, 'subscribe', function subscribe(options?: unknown): Promise<unknown> {
      const init = (options && typeof options === 'object' ? options : {}) as {
        userVisibleOnly?: unknown
        applicationServerKey?: unknown
      }
      if (init.userVisibleOnly !== true) {
        return fail('NotSupportedError', "Push subscriptions that don't enable userVisibleOnly are not supported.")
      }
      let applicationServerKey: string | null = null
      if (init.applicationServerKey !== undefined && init.applicationServerKey !== null) {
        if (typeof init.applicationServerKey === 'string') {
          applicationServerKey = init.applicationServerKey.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
        } else {
          applicationServerKey = toBase64Url(init.applicationServerKey)
        }
        if (applicationServerKey === null) {
          return Promise.reject(new TypeError("Failed to execute 'subscribe' on 'PushManager': The provided applicationServerKey is not valid."))
        }
      }
      const registrationScope = registration.scope
      return bridge.permission().then((state) => {
        if (state === 'prompt') {
          if (mode !== 'page' || !scope.Notification || typeof scope.Notification.requestPermission !== 'function') {
            return fail('NotAllowedError', 'Registration failed - permission denied')
          }
          return Promise.resolve(scope.Notification.requestPermission()).then((answer: string) => {
            if (answer !== 'granted') {
              return fail('NotAllowedError', 'Registration failed - permission denied')
            }
            return undefined
          })
        }
        if (state === 'denied') {
          return fail('NotAllowedError', 'Registration failed - permission denied')
        }
        return undefined
      }).then(() => bridge.subscribe({ scope: registrationScope, userVisibleOnly: true, applicationServerKey })).then((result) => {
        if (result.ok) {
          return makeSubscription(result.subscription, registrationScope)
        }
        if (result.error === 'permission-denied') {
          return fail('NotAllowedError', 'Registration failed - permission denied')
        }
        if (result.error === 'not-supported') {
          return fail('NotSupportedError', 'Registration failed - push is not supported')
        }
        if (result.error === 'invalid') {
          return fail('InvalidStateError', 'Registration failed - A subscription with a different applicationServerKey already exists')
        }
        return fail('AbortError', 'Registration failed - push service error')
      })
    })
    define(manager, 'getSubscription', function getSubscription(): Promise<unknown> {
      const registrationScope = registration.scope
      return bridge.get({ scope: registrationScope }).then((data) => {
        if (!data) {
          return null
        }
        return makeSubscription(data, registrationScope)
      })
    })
    define(manager, 'permissionState', function permissionState(): Promise<string> {
      return bridge.permission()
    })
    return manager
  }

  Object.defineProperty(registrationPrototype, 'pushManager', {
    configurable: true,
    enumerable: true,
    get: function pushManager(this: { scope: string }): object {
      let manager = managers.get(this)
      if (!manager) {
        manager = makeManager(this)
        managers.set(this, manager)
      }
      return manager
    }
  })
  try {
    Object.defineProperty(scope.PushManager, 'supportedContentEncodings', {
      configurable: true,
      enumerable: true,
      get: function supportedContentEncodings(): string[] {
        return ['aes128gcm', 'aesgcm']
      }
    })
  } catch {}

  const originalUnregister = registrationPrototype.unregister
  if (typeof originalUnregister === 'function') {
    Object.defineProperty(registrationPrototype, 'unregister', {
      configurable: true,
      writable: true,
      enumerable: true,
      value: function unregister(this: { scope: string }): Promise<boolean> {
        const registrationScope = this.scope
        return bridge.unsubscribe({ scope: registrationScope }).then(
          () => originalUnregister.call(this),
          () => originalUnregister.call(this)
        )
      }
    })
  }

  function absolute(value: unknown): string {
    if (typeof value !== 'string' || value === '') {
      return ''
    }
    try {
      return new URL(value, scope.location.href).href
    } catch {
      return ''
    }
  }

  function readOptions(init: unknown): PushNotificationOptions {
    const source = (init && typeof init === 'object' ? init : {}) as Record<string, unknown>
    let data: string | null = null
    if (source.data !== undefined) {
      try {
        const text = JSON.stringify(source.data)
        if (typeof text === 'string') {
          data = text
        }
      } catch {}
    }
    const actions: { action: string; title: string; icon?: string }[] = []
    if (Array.isArray(source.actions)) {
      for (const item of source.actions.slice(0, 10)) {
        if (item && typeof item === 'object') {
          const entry = item as { action?: unknown; title?: unknown; icon?: unknown }
          const action: { action: string; title: string; icon?: string } = {
            action: String(entry.action ?? ''),
            title: String(entry.title ?? '')
          }
          const icon = absolute(entry.icon)
          if (icon) {
            action.icon = icon
          }
          actions.push(action)
        }
      }
    }
    return {
      body: typeof source.body === 'string' ? source.body : '',
      tag: typeof source.tag === 'string' ? source.tag : '',
      icon: absolute(source.icon),
      badge: absolute(source.badge),
      image: absolute(source.image),
      silent: typeof source.silent === 'boolean' ? source.silent : null,
      requireInteraction: source.requireInteraction === true,
      renotify: source.renotify === true,
      dir: typeof source.dir === 'string' ? source.dir : 'auto',
      lang: typeof source.lang === 'string' ? source.lang : '',
      timestamp: typeof source.timestamp === 'number' ? source.timestamp : Date.now(),
      data,
      actions
    }
  }

  Object.defineProperty(registrationPrototype, 'showNotification', {
    configurable: true,
    writable: true,
    enumerable: true,
    value: function showNotification(this: { scope: string }, title?: unknown, init?: unknown): Promise<void> {
      if (arguments.length === 0) {
        return Promise.reject(new TypeError("Failed to execute 'showNotification' on 'ServiceWorkerRegistration': 1 argument required, but only 0 present."))
      }
      return bridge.show({ title: String(title), options: readOptions(init), scope: this.scope }).then((shown) => {
        if (!shown) {
          return Promise.reject(new TypeError("Failed to execute 'showNotification' on 'ServiceWorkerRegistration': No notification permission has been granted for this origin."))
        }
        return undefined
      })
    }
  })

  function makeNotification(entry: ShownNotificationData): unknown {
    const notification = Object.create(scope.Notification ? scope.Notification.prototype : Object.prototype)
    let data: unknown = null
    if (entry.options.data !== null) {
      try {
        data = JSON.parse(entry.options.data)
      } catch {}
    }
    const fields: Record<string, unknown> = {
      title: entry.title,
      body: entry.options.body,
      tag: entry.options.tag,
      icon: entry.options.icon,
      badge: entry.options.badge,
      image: entry.options.image,
      silent: entry.options.silent,
      requireInteraction: entry.options.requireInteraction,
      renotify: entry.options.renotify,
      dir: entry.options.dir,
      lang: entry.options.lang,
      timestamp: entry.options.timestamp,
      actions: entry.options.actions,
      data
    }
    for (const name of Object.keys(fields)) {
      define(notification, name, fields[name])
    }
    define(notification, 'close', function close(): void {
      bridge.close({ id: entry.id })
    })
    return notification
  }

  Object.defineProperty(registrationPrototype, 'getNotifications', {
    configurable: true,
    writable: true,
    enumerable: true,
    value: function getNotifications(this: { scope: string }, filter?: unknown): Promise<unknown[]> {
      let tag = ''
      if (filter && typeof filter === 'object' && typeof (filter as { tag?: unknown }).tag === 'string') {
        tag = (filter as { tag: string }).tag
      }
      return bridge.notifications({ tag, scope: this.scope }).then((entries) => entries.map(makeNotification))
    }
  })

  if (mode !== 'worker') {
    return
  }

  // navigator.setAppBadge() inside a worker badges the tabs of the site.
  const workerNavigator = scope.navigator
  if (workerNavigator) {
    const defineBadge = (name: string, value: (...args: unknown[]) => Promise<void>): void => {
      try {
        Object.defineProperty(workerNavigator, name, { value, configurable: true, enumerable: false, writable: true })
      } catch {}
    }
    defineBadge('setAppBadge', function setAppBadge(...args: unknown[]): Promise<void> {
      const contents = args[0]
      const value = Number(contents)
      if (contents === undefined || contents === null || !Number.isFinite(value) || value < 0) {
        bridge.badge({ kind: 'set', count: null })
      } else if (Math.floor(value) === 0) {
        bridge.badge({ kind: 'clear' })
      } else {
        bridge.badge({ kind: 'set', count: Math.min(Math.floor(value), 99999) })
      }
      return Promise.resolve()
    })
    defineBadge('clearAppBadge', function clearAppBadge(): Promise<void> {
      bridge.badge({ kind: 'clear' })
      return Promise.resolve()
    })
  }

  // The worker event dispatcher builds notification objects the same way.
  define(scope, '__polaMakeNotification', makeNotification, true)
  Object.defineProperty(scope, '__polaMakeNotification', { enumerable: false })

  if (scope.Clients && scope.Clients.prototype) {
    Object.defineProperty(scope.Clients.prototype, 'openWindow', {
      configurable: true,
      writable: true,
      enumerable: true,
      value: function openWindow(url?: unknown): Promise<null> {
        const target = absolute(url)
        if (!target) {
          return Promise.reject(new TypeError("Failed to execute 'openWindow' on 'Clients': Invalid URL."))
        }
        return bridge.openWindow({ url: target }).then((allowed) => {
          if (!allowed) {
            return Promise.reject(new DOMException('Not allowed to open a window.', 'InvalidAccessError'))
          }
          return null
        })
      }
    })
  }
  if (scope.WindowClient && scope.WindowClient.prototype) {
    Object.defineProperty(scope.WindowClient.prototype, 'focus', {
      configurable: true,
      writable: true,
      enumerable: true,
      value: function focus(this: { url: string }): Promise<unknown> {
        return bridge.focus({ url: this.url }).then(() => this)
      }
    })
  }
}
