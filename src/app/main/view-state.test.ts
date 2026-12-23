import { describe, expect, it } from 'vitest'
import type { ViewState } from '@/shared/common/types'
import { buildViewStateForWindow, type ViewStateDeps } from './view-state'

const state = { ready: true } as unknown as ViewState

function deps(overrides: Partial<ViewStateDeps> = {}): ViewStateDeps & { runs: number[]; builds: number } {
  const runs: number[] = []
  const counter = { builds: 0 }
  return {
    isLive: () => true,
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

  it('returns null and builds nothing for a window that is gone', () => {
    const d = deps({ isLive: () => false })

    expect(buildViewStateForWindow(7, d)).toBeNull()
    expect(d.runs).toEqual([])
    expect(d.builds).toBe(0)
  })

  it('never substitutes the state of another window for a missing one', () => {
    const lastFocusedState = { ready: true, windowId: 1 } as unknown as ViewState
    const result = buildViewStateForWindow(
      7,
      deps({ isLive: (id) => id === 1, build: () => lastFocusedState })
    )

    expect(result).toBeNull()
  })
})
