import type { BadgeMessage } from '../shared/contract'

interface ShimNavigator {
  setAppBadge?: (contents?: unknown) => Promise<void>
  clearAppBadge?: () => Promise<void>
}

interface ShimScope {
  navigator?: ShimNavigator
}

// Runs in the page's main world through contextBridge.executeInMainWorld, so the function is
// serialized: it must not reference anything outside its own body.
export function installBadgeShim(report: (message: BadgeMessage) => void): void {
  const scope = globalThis as unknown as ShimScope
  const navigatorLike = scope.navigator
  if (!navigatorLike) {
    return
  }
  const maxCount = 99999

  function define(name: 'setAppBadge' | 'clearAppBadge', value: (...args: unknown[]) => Promise<void>): void {
    const target = navigatorLike as unknown as Record<string, unknown>
    try {
      Object.defineProperty(navigatorLike, name, {
        value,
        configurable: true,
        enumerable: false,
        writable: true
      })
    } catch {
      target[name] = value
    }
  }

  function send(message: BadgeMessage): void {
    try {
      report(message)
    } catch {}
  }

  define('setAppBadge', function setAppBadge(...args: unknown[]): Promise<void> {
    const contents = args[0]
    if (contents === undefined || contents === null) {
      send({ kind: 'set', count: null })
      return Promise.resolve()
    }
    const value = Number(contents)
    if (!Number.isFinite(value) || value < 0) {
      send({ kind: 'set', count: null })
      return Promise.resolve()
    }
    const count = Math.min(Math.floor(value), maxCount)
    if (count === 0) {
      send({ kind: 'clear' })
    } else {
      send({ kind: 'set', count })
    }
    return Promise.resolve()
  })

  define('clearAppBadge', function clearAppBadge(): Promise<void> {
    send({ kind: 'clear' })
    return Promise.resolve()
  })
}
