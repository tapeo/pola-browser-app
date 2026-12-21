import { beforeEach, describe, expect, it } from 'vitest'

import { UNSUPPORTED_KEY_SYSTEM_PREFIXES, type DrmKeySystemRequest } from '../shared/contract'
import { installDrmShim } from './shim'

interface FakeNavigator {
  requestMediaKeySystemAccess?: (...args: unknown[]) => unknown
}

interface Harness {
  navigator: FakeNavigator
  reports: DrmKeySystemRequest[]
  originalCalls: { self: unknown; args: unknown[] }[]
  install(): void
}

function harness(): Harness {
  const reports: DrmKeySystemRequest[] = []
  const originalCalls: { self: unknown; args: unknown[] }[] = []
  const original = function (this: unknown, ...args: unknown[]): unknown {
    originalCalls.push({ self: this, args })
    return Promise.resolve({ original: true })
  }
  const navigatorLike: FakeNavigator = { requestMediaKeySystemAccess: original }
  Object.defineProperty(globalThis, 'navigator', {
    value: navigatorLike,
    configurable: true,
    writable: true
  })
  return {
    navigator: navigatorLike,
    reports,
    originalCalls,
    install() {
      installDrmShim([...UNSUPPORTED_KEY_SYSTEM_PREFIXES], (request) => {
        reports.push(request)
      })
    }
  }
}

describe('installDrmShim', () => {
  let current: Harness

  beforeEach(() => {
    current = harness()
  })

  it('reports unsupported Widevine and PlayReady requests and forwards the call', async () => {
    current.install()
    const configurations = [{ initDataTypes: ['cenc'] }]
    const result = await (current.navigator.requestMediaKeySystemAccess as (...args: unknown[]) => Promise<unknown>)(
      'com.widevine.alpha',
      configurations
    )
    expect(result).toEqual({ original: true })
    expect(current.reports).toEqual([{ keySystem: 'com.widevine.alpha' }])
    expect(current.originalCalls).toHaveLength(1)
    expect(current.originalCalls[0].self).toBe(current.navigator)
    expect(current.originalCalls[0].args).toEqual(['com.widevine.alpha', configurations])

    await (current.navigator.requestMediaKeySystemAccess as (...args: unknown[]) => Promise<unknown>)(
      'com.microsoft.playready.recommendation',
      []
    )
    expect(current.reports).toEqual([
      { keySystem: 'com.widevine.alpha' },
      { keySystem: 'com.microsoft.playready.recommendation' }
    ])
  })

  it('reports each key system once per frame and ignores clearkey', async () => {
    current.install()
    const request = current.navigator.requestMediaKeySystemAccess as (...args: unknown[]) => Promise<unknown>
    await request('com.widevine.alpha', [])
    await request(' com.widevine.alpha ', [])
    await request('org.w3.clearkey', [])
    expect(current.reports).toEqual([{ keySystem: 'com.widevine.alpha' }])
    expect(current.originalCalls).toHaveLength(3)
  })

  it('does nothing when the browser api is missing', () => {
    Object.defineProperty(globalThis, 'navigator', {
      value: {},
      configurable: true,
      writable: true
    })
    expect(() => current.install()).not.toThrow()
    expect(current.reports).toEqual([])
  })
})
