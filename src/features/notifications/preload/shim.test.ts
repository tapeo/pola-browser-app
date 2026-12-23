import { beforeEach, describe, expect, it } from 'vitest'
import type { BadgeMessage } from '../shared/contract'
import { installBadgeShim } from './shim'

interface FakeNavigator {
  setAppBadge?: (contents?: unknown) => Promise<void>
  clearAppBadge?: () => Promise<void>
}

describe('installBadgeShim', () => {
  let navigatorLike: FakeNavigator
  let reports: BadgeMessage[]

  beforeEach(() => {
    reports = []
    navigatorLike = {}
    Object.defineProperty(globalThis, 'navigator', { value: navigatorLike, configurable: true, writable: true })
    installBadgeShim((message) => {
      reports.push(message)
    })
  })

  it('reports numbers and resolves', async () => {
    await expect(navigatorLike.setAppBadge?.(5)).resolves.toBeUndefined()
    await navigatorLike.setAppBadge?.('7')
    await navigatorLike.setAppBadge?.(4.9)
    expect(reports).toEqual([
      { kind: 'set', count: 5 },
      { kind: 'set', count: 7 },
      { kind: 'set', count: 4 }
    ])
  })

  it('reports the dot form without a number', async () => {
    await navigatorLike.setAppBadge?.()
    await navigatorLike.setAppBadge?.(undefined)
    await navigatorLike.setAppBadge?.(Number.NaN)
    await navigatorLike.setAppBadge?.(-3)
    expect(reports).toEqual([
      { kind: 'set', count: null },
      { kind: 'set', count: null },
      { kind: 'set', count: null },
      { kind: 'set', count: null }
    ])
  })

  it('treats zero and clearAppBadge as a clear', async () => {
    await navigatorLike.setAppBadge?.(0)
    await navigatorLike.clearAppBadge?.()
    expect(reports).toEqual([{ kind: 'clear' }, { kind: 'clear' }])
  })

  it('caps huge numbers', async () => {
    await navigatorLike.setAppBadge?.(1e12)
    expect(reports).toEqual([{ kind: 'set', count: 99999 }])
  })

  it('survives a failing reporter', async () => {
    navigatorLike = {}
    Object.defineProperty(globalThis, 'navigator', { value: navigatorLike, configurable: true, writable: true })
    installBadgeShim(() => {
      throw new Error('boom')
    })
    await expect(navigatorLike.setAppBadge?.(1)).resolves.toBeUndefined()
  })
})
