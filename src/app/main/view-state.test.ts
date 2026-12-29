import { describe, expect, it } from 'vitest'
import type { ViewState } from '@/shared/common/types'
import { buildViewStateForWindow, type ViewStateDeps } from './view-state'

const state = { ready: true } as unknown as ViewState

function deps(overrides: Partial<ViewStateDeps> = {}): ViewStateDeps & { runs: number[]; builds: number } {
  const runs: number[] = []
  const counter = { builds: 0 }
  return {
    isLive: () => true,
    dataWindow: (windowId) => windowId,
    runInWindow: (windowId, fn) => {
      runs.push(windowId)
      return fn()
    },
    build: () => {
      counter.builds += 1
      return state
    },
    ...overrides,
    runs,
    get builds() {
      return counter.builds
    }
  }
}

describe('buildViewStateForWindow', () => {
  it('builds the state inside the target window context', () => {
    const d = deps()
    const result = buildViewStateForWindow(7, d)

    expect(result).toBe(state)
    expect(d.runs).toEqual([7])
    expect(d.builds).toBe(1)
  })

  it('builds in the data window when it differs from the real window', () => {
    const d = deps({ dataWindow: () => 3 })
    const result = buildViewStateForWindow(7, d)

    expect(result).toBe(state)
    expect(d.runs).toEqual([3])
    expect(d.builds).toBe(1)
  })

  it('builds without a window context when no data window exists', () => {
    const d = deps({ dataWindow: () => null })
    const result = buildViewStateForWindow(7, d)

    expect(result).toBe(state)
    expect(d.runs).toEqual([])
    expect(d.builds).toBe(1)
  })

  it('returns null and builds nothing for a window that is gone', () => {
    const d = deps({ isLive: () => false })

    expect(buildViewStateForWindow(7, d)).toBeNull()
    expect(d.runs).toEqual([])
    expect(d.builds).toBe(0)
  })
})
