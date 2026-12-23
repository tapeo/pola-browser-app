import { afterEach, describe, expect, it, vi } from 'vitest'
import { ViewRegistry } from './view'

describe('ViewRegistry.build', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('merges the base and every provider', () => {
    const registry = new ViewRegistry()
    registry.setBase(() => ({ ready: true }))
    registry.register(() => ({ a: 1 }))
    registry.register(() => ({ b: 2 }))

    expect(registry.build()).toEqual({ ready: true, a: 1, b: 2 })
  })

  it('keeps the state of the other providers when one throws', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const registry = new ViewRegistry()
    registry.register(() => ({ before: true }))
    registry.register(() => {
      throw new Error('TabManager not initialized')
    })
    registry.register(() => ({ after: true }))

    expect(registry.build()).toEqual({ before: true, after: true })
    expect(console.error).toHaveBeenCalledTimes(1)
  })
})
