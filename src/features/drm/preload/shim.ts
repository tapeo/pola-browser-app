import type { DrmKeySystemRequest } from '../shared/contract'

interface ShimNavigator {
  requestMediaKeySystemAccess?: (...args: unknown[]) => unknown
}

interface ShimScope {
  navigator?: ShimNavigator
}

export function installDrmShim(
  prefixes: readonly string[],
  report: (request: DrmKeySystemRequest) => void
): void {
  const scope = globalThis as unknown as ShimScope
  const navigatorLike = scope.navigator
  if (!navigatorLike) {
    return
  }
  const originalCandidate = navigatorLike.requestMediaKeySystemAccess
  if (typeof originalCandidate !== 'function') {
    return
  }
  const original = originalCandidate as (this: unknown, ...args: unknown[]) => unknown
  const reportedKeys = new Set<string>()

  function matchesUnsupportedPrefix(keySystem: string): boolean {
    const normalized = keySystem.trim().toLowerCase()
    for (const rawPrefix of prefixes) {
      const prefix = String(rawPrefix).trim().toLowerCase()
      if (!prefix) {
        continue
      }
      if (prefix.endsWith('.')) {
        if (normalized.startsWith(prefix)) {
          return true
        }
        continue
      }
      if (normalized === prefix || normalized.startsWith(`${prefix}.`)) {
        return true
      }
    }
    return false
  }

  function wrappedRequestMediaKeySystemAccess(this: unknown, ...args: unknown[]): unknown {
    const keySystem = args[0]
    if (typeof keySystem === 'string' && matchesUnsupportedPrefix(keySystem)) {
      const key = keySystem.trim().toLowerCase()
      if (!reportedKeys.has(key)) {
        reportedKeys.add(key)
        try {
          report({ keySystem: keySystem.trim() })
        } catch {}
      }
    }
    return original.apply(navigatorLike, args)
  }

  try {
    Object.defineProperty(navigatorLike, 'requestMediaKeySystemAccess', {
      value: wrappedRequestMediaKeySystemAccess,
      configurable: true,
      enumerable: false,
      writable: true
    })
  } catch {
    navigatorLike.requestMediaKeySystemAccess = wrappedRequestMediaKeySystemAccess
  }
}
