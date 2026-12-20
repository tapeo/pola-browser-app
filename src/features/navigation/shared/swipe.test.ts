import { describe, expect, it } from 'vitest'
import { createSwipeTracker, normalizeWheelDelta, SWIPE_IDLE_MS, SWIPE_THRESHOLD, trackSwipeWheel } from './swipe'

function input(deltaX: number, now: number, overrides?: Partial<Parameters<typeof trackSwipeWheel>[1]>) {
  return {
    deltaX,
    deltaY: 0,
    now,
    blocked: false,
    canScroll: false,
    ...overrides
  }
}

describe('trackSwipeWheel', () => {
  it('triggers back after accumulating a left swipe', () => {
    let tracker = createSwipeTracker()
    const first = trackSwipeWheel(tracker, input(-SWIPE_THRESHOLD / 2, 100))
    tracker = first.tracker
    expect(first.trigger).toBe(null)
    expect(first.handled).toBe(true)
    const second = trackSwipeWheel(tracker, input(-SWIPE_THRESHOLD / 2, 120))
    expect(second.trigger).toBe('back')
    expect(second.handled).toBe(true)
  })

  it('triggers forward after accumulating a right swipe', () => {
    let tracker = createSwipeTracker()
    tracker = trackSwipeWheel(tracker, input(SWIPE_THRESHOLD / 2, 100)).tracker
    const second = trackSwipeWheel(tracker, input(SWIPE_THRESHOLD / 2, 120))
    expect(second.trigger).toBe('forward')
  })

  it('fires only once per gesture until the gesture goes idle', () => {
    let tracker = createSwipeTracker()
    tracker = trackSwipeWheel(tracker, input(-SWIPE_THRESHOLD, 100)).tracker
    const repeated = trackSwipeWheel(tracker, input(-SWIPE_THRESHOLD, 120))
    expect(repeated.trigger).toBe(null)
    expect(repeated.handled).toBe(true)
    tracker = repeated.tracker
    const afterIdle = trackSwipeWheel(tracker, input(-SWIPE_THRESHOLD, 120 + SWIPE_IDLE_MS + 1))
    expect(afterIdle.trigger).toBe('back')
  })

  it('ignores blocked wheel events and horizontal page scrolling', () => {
    const blocked = trackSwipeWheel(createSwipeTracker(), input(-SWIPE_THRESHOLD * 2, 100, { blocked: true }))
    expect(blocked.trigger).toBe(null)
    expect(blocked.handled).toBe(false)
    const scrolling = trackSwipeWheel(createSwipeTracker(), input(-SWIPE_THRESHOLD * 2, 100, { canScroll: true }))
    expect(scrolling.trigger).toBe(null)
    expect(scrolling.handled).toBe(false)
  })

  it('ignores vertical or diagonal events', () => {
    const vertical = trackSwipeWheel(createSwipeTracker(), input(-SWIPE_THRESHOLD * 2, 100, { deltaY: 300 }))
    expect(vertical.trigger).toBe(null)
    expect(vertical.handled).toBe(false)
  })

  it('resets the accumulated distance when the direction changes', () => {
    let tracker = createSwipeTracker()
    tracker = trackSwipeWheel(tracker, input(-SWIPE_THRESHOLD * 0.8, 100)).tracker
    const reversed = trackSwipeWheel(tracker, input(SWIPE_THRESHOLD * 0.8, 120))
    expect(reversed.trigger).toBe(null)
    expect(reversed.tracker.direction).toBe('forward')
    expect(reversed.tracker.distance).toBe(SWIPE_THRESHOLD * 0.8)
  })

  it('normalizes line and page wheel deltas', () => {
    expect(normalizeWheelDelta(2, 0, 800)).toBe(2)
    expect(normalizeWheelDelta(2, 1, 800)).toBe(32)
    expect(normalizeWheelDelta(2, 2, 800)).toBe(1600)
  })
})
