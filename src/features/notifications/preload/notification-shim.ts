import type { NotificationEvent } from '../shared/contract'

interface ShimOptions {
  // The stored permission is "ask": Chromium answers `denied` for it, which makes well-behaved
  // sites believe they are blocked and never show their request.
  ask: boolean
}

// Runs in the page's main world through contextBridge.executeInMainWorld, so the function is
// serialized: it must not reference anything outside its own body.
export function installNotificationShim(options: ShimOptions, report: (event: NotificationEvent) => void): void {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scope = globalThis as any
  const Original = scope.Notification
  if (typeof Original !== 'function') {
    return
  }
  let ask = Boolean(options && options.ask)

  const permissionDescriptor = Object.getOwnPropertyDescriptor(Original, 'permission')

  function realPermission(): string {
    try {
      if (permissionDescriptor && permissionDescriptor.get) {
        return String(permissionDescriptor.get.call(Original))
      }
    } catch {}
    return 'denied'
  }

  function send(event: NotificationEvent): void {
    try {
      report(event)
    } catch {}
  }

  const originalRequestPermission = Original.requestPermission

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const Wrapped: any = function Notification(this: unknown, ...args: unknown[]): unknown {
    if (!new.target) {
      throw new TypeError(
        "Failed to construct 'Notification': Please use the 'new' operator, this DOM object constructor cannot be called as a function."
      )
    }
    const instance = Reflect.construct(Original, args, new.target)
    const init = args[1]
    let tag = ''
    if (init && typeof init === 'object') {
      const value = (init as { tag?: unknown }).tag
      if (typeof value === 'string') {
        tag = value.slice(0, 200)
      }
    }
    if (realPermission() === 'granted') {
      send({ kind: 'shown', tag })
    }
    try {
      instance.addEventListener('click', () => {
        send({ kind: 'click' })
      })
    } catch {}
    return instance
  }

  Object.setPrototypeOf(Wrapped, Original)
  Wrapped.prototype = Original.prototype
  try {
    Object.defineProperty(Wrapped, 'name', { value: 'Notification', configurable: true })
  } catch {}

  Object.defineProperty(Wrapped, 'permission', {
    configurable: true,
    enumerable: true,
    get(): string {
      const real = realPermission()
      if (ask && real === 'denied') {
        return 'default'
      }
      return real
    }
  })

  Object.defineProperty(Wrapped, 'requestPermission', {
    configurable: true,
    writable: true,
    enumerable: true,
    value: function requestPermission(callback?: unknown): Promise<string> {
      if (typeof originalRequestPermission !== 'function') {
        return Promise.resolve(realPermission())
      }
      const activation = scope.navigator && scope.navigator.userActivation
      let active = true
      if (activation && typeof activation.isActive === 'boolean') {
        active = activation.isActive
      }
      // Without a user action the prompt never opens: sites that ask on load would otherwise start
      // showing it now that they see `default` instead of `denied`.
      if (ask && !active) {
        if (typeof callback === 'function') {
          try {
            callback('default')
          } catch {}
        }
        return Promise.resolve('default')
      }
      return Promise.resolve(originalRequestPermission.call(Original, callback)).then((value: string) => {
        if (value !== 'default') {
          ask = false
        }
        return value
      })
    }
  })

  try {
    Object.defineProperty(scope, 'Notification', {
      configurable: true,
      writable: true,
      enumerable: false,
      value: Wrapped
    })
  } catch {
    scope.Notification = Wrapped
  }

  const permissions = scope.navigator && scope.navigator.permissions
  if (permissions && typeof permissions.query === 'function') {
    const originalQuery = permissions.query
    try {
      Object.defineProperty(permissions, 'query', {
        configurable: true,
        writable: true,
        enumerable: false,
        value: function query(descriptor: unknown): Promise<unknown> {
          const result = originalQuery.call(permissions, descriptor)
          if (!descriptor || (descriptor as { name?: unknown }).name !== 'notifications') {
            return result
          }
          return Promise.resolve(result).then((status: { state: string }) => {
            const real = status.state
            if (real !== 'denied' || !ask) {
              return status
            }
            try {
              Object.defineProperty(status, 'state', {
                configurable: true,
                get(): string {
                  if (ask) {
                    return 'prompt'
                  }
                  return real
                }
              })
            } catch {}
            return status
          })
        }
      })
    } catch {}
  }

  const registration = scope.ServiceWorkerRegistration
  if (registration && registration.prototype) {
    // Electron accepts showNotification() and shows nothing, so a page-initiated one is turned into
    // a regular notification. Actions are not supported there. Notifications raised inside a
    // service worker are out of reach.
    try {
      Object.defineProperty(registration.prototype, 'showNotification', {
        configurable: true,
        writable: true,
        enumerable: true,
        value: function showNotification(title: unknown, init?: unknown): Promise<void> {
          try {
            const copy: Record<string, unknown> = {}
            if (init && typeof init === 'object') {
              for (const key of Object.keys(init as Record<string, unknown>)) {
                if (key !== 'actions') {
                  copy[key] = (init as Record<string, unknown>)[key]
                }
              }
            }
            new Wrapped(title, copy)
          } catch (error) {
            return Promise.reject(error)
          }
          return Promise.resolve()
        }
      })
      Object.defineProperty(registration.prototype, 'getNotifications', {
        configurable: true,
        writable: true,
        enumerable: true,
        value: function getNotifications(): Promise<unknown[]> {
          return Promise.resolve([])
        }
      })
    } catch {}
  }
}
