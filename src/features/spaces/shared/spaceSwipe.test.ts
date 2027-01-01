import { describe, expect, it } from 'vitest'
import {
  createSpaceSwipeState,
  elasticSpaceOffset,
  feedSpaceSwipe,
  finishSpaceSwipe,
  isWheelWheelSample,
  normalizeSpaceWheelDelta,
  startsSpaceSwipe,
  SWIPE_ELASTIC_MAX_PX,
  SWIPE_IDLE_MS,
  SWIPE_STEP_PX,
  type SpaceSwipeInput,
  type SpaceSwipeState
} from './spaceSwipe'

const PAGE = 200

function touchWheelDelta(deltaX: number): number {
  return deltaX * 3 + 1.5
}

function input(deltaX: number, deltaY: number, now: number, overrides: Partial<SpaceSwipeInput> = {}): SpaceSwipeInput {
  return {
    deltaX,
    deltaY,
    wheelDeltaX: touchWheelDelta(deltaX),
    now,
    mode: 0,
    pageWidth: PAGE,
    reducedMotion: false,
    blocked: false,
    canNext: true,
    canPrev: true,
    ...overrides
  }
}

function feed(state: SpaceSwipeState, deltaX: number, deltaY: number, now: number, overrides: Partial<SpaceSwipeInput> = {}) {
  return feedSpaceSwipe(state, input(deltaX, deltaY, now, overrides))
}

function dragTo(distance: number, steps: number, interval: number, overrides: Partial<SpaceSwipeInput> = {}) {
  let state = createSpaceSwipeState()
  let offset = 0
  const chunk = distance / steps
  for (let index = 0; index < steps; index += 1) {
    const outcome = feed(state, chunk, 0, index * interval, overrides)
    state = outcome.state
    offset = outcome.offset
  }
  return { state, offset, lastAt: (steps - 1) * interval }
}

describe('feedSpaceSwipe axis', () => {
  it('stays pending under the start threshold', () => {
    const outcome = feed(createSpaceSwipeState(), 3, 1, 10)
    expect(outcome.state.phase).toBe('pending')
    expect(outcome.trigger).toBeNull()
    expect(outcome.prevent).toBe(true)
  })

  it('starts following at 8 horizontal pixels over 1.35 of the vertical travel', () => {
    let state = feed(createSpaceSwipeState(), 6, 1, 10).state
    const outcome = feed(state, 4, 2, 20)
    state = outcome.state
    expect(state.phase).toBe('following')
    expect(state.distance).toBe(10)
    expect(outcome.offset).toBe(10)
  })

  it('ignores a vertical gesture and lets the native scroll run', () => {
    let state = feed(createSpaceSwipeState(), 1, 5, 10).state
    expect(state.phase).toBe('pending')
    const outcome = feed(state, 1, 6, 20)
    state = outcome.state
    expect(state.phase).toBe('vertical')
    expect(outcome.prevent).toBe(false)
    const later = feed(state, 0, 20, 40)
    expect(later.state.phase).toBe('vertical')
    expect(later.prevent).toBe(false)
  })

  it('needs the horizontal ratio once both axes have travel', () => {
    let state = feed(createSpaceSwipeState(), 6, 0, 10).state
    state = feed(state, 2, 6, 20).state
    expect(state.phase).toBe('pending')
    state = feed(state, 0, 3, 30).state
    expect(state.phase).toBe('vertical')
  })

  it('resets after a pause', () => {
    let state = feed(createSpaceSwipeState(), 5, 0, 10).state
    state = feed(state, 5, 0, 10 + SWIPE_IDLE_MS + 10).state
    expect(state.phase).toBe('pending')
    expect(state.travelX).toBe(5)
  })
})

describe('feedSpaceSwipe offsets', () => {
  it('follows the fingers within the page', () => {
    const { state, offset } = dragTo(60, 3, 20)
    expect(state.phase).toBe('following')
    expect(offset).toBe(60)
  })

  it('resists at the edge without changing space', () => {
    const { state, offset } = dragTo(300, 5, 20, { canNext: false, canPrev: true })
    expect(state.phase).toBe('following')
    expect(offset).toBeLessThan(state.distance)
    expect(offset).toBeGreaterThan(0)
    expect(offset).toBeLessThanOrEqual(SWIPE_ELASTIC_MAX_PX)
  })

  it('drags freely in the allowed direction', () => {
    expect(elasticSpaceOffset(50, PAGE, true, true)).toBe(50)
    expect(elasticSpaceOffset(-50, PAGE, true, true)).toBe(-50)
    expect(elasticSpaceOffset(50, PAGE, false, true)).toBeLessThan(50)
  })

  it('ends the gesture after a full page', () => {
    let state = dragTo(150, 3, 20).state
    const outcome = feed(state, 80, 0, 100)
    state = outcome.state
    expect(outcome.trigger).toBe('next')
    expect(state.phase).toBe('discarding')
    expect(outcome.offset).toBe(PAGE)
  })

  it('does not end the gesture on a full page at the edge', () => {
    let state = createSpaceSwipeState()
    let outcome = feed(state, 120, 0, 10, { canNext: false })
    state = outcome.state
    outcome = feed(state, 120, 0, 30, { canNext: false })
    expect(outcome.trigger).toBeNull()
    expect(outcome.state.phase).toBe('following')
    expect(outcome.offset).toBeLessThan(PAGE)
  })
})

describe('finishSpaceSwipe release', () => {
  it('switches after half a page even without speed', () => {
    const { state, lastAt } = dragTo(130, 8, 110)
    const release = finishSpaceSwipe(state, { now: lastAt + SWIPE_IDLE_MS, pageWidth: PAGE, canNext: true, canPrev: true })
    expect(release.target).toBe('next')
    expect(release.state.phase).toBe('discarding')
  })

  it('returns when the drag stays under half a page and is slow', () => {
    const { state, lastAt } = dragTo(80, 8, 110)
    const release = finishSpaceSwipe(state, { now: lastAt + SWIPE_IDLE_MS, pageWidth: PAGE, canNext: true, canPrev: true })
    expect(release.target).toBeNull()
  })

  it('switches on a flick inside the half page', () => {
    const { state, lastAt } = dragTo(60, 4, 16)
    const release = finishSpaceSwipe(state, { now: lastAt + SWIPE_IDLE_MS, pageWidth: PAGE, canNext: true, canPrev: true })
    expect(release.target).toBe('next')
  })

  it('goes to the previous space on a leftward drag', () => {
    const { state, lastAt } = dragTo(-130, 5, 20)
    const release = finishSpaceSwipe(state, { now: lastAt + SWIPE_IDLE_MS, pageWidth: PAGE, canNext: true, canPrev: true })
    expect(release.target).toBe('prev')
  })

  it('does not switch past the edge', () => {
    const { state, lastAt } = dragTo(130, 5, 20)
    const release = finishSpaceSwipe(state, { now: lastAt + SWIPE_IDLE_MS, pageWidth: PAGE, canNext: false, canPrev: true })
    expect(release.target).toBeNull()
  })

  it('does not switch a returning drag', () => {
    let state = createSpaceSwipeState()
    let now = 0
    for (const delta of [20, 20, 20, 20, 20, 20, -90]) {
      state = feed(state, delta, 0, now).state
      now += 12
    }
    const release = finishSpaceSwipe(state, { now: now + SWIPE_IDLE_MS, pageWidth: PAGE, canNext: true, canPrev: true })
    expect(release.target).toBeNull()
  })

  it('finishes the expired gesture when the next event arrives late', () => {
    let state = dragTo(130, 3, 20).state
    const outcome = feed(state, 5, 0, 500)
    expect(outcome.trigger).toBe('next')
    expect(outcome.state.phase).toBe('discarding')
  })
})

describe('reduced motion touchpad gestures', () => {
  it('switches once at the step threshold', () => {
    let state = createSpaceSwipeState()
    let outcome = feed(state, 20, 0, 10, { reducedMotion: true })
    state = outcome.state
    expect(outcome.trigger).toBeNull()
    expect(outcome.state.phase).toBe('following')
    outcome = feed(state, 20, 0, 25, { reducedMotion: true })
    state = outcome.state
    expect(outcome.trigger).toBe('next')
    expect(outcome.offset).toBe(0)
    outcome = feed(state, 10, 0, 40, { reducedMotion: true })
    expect(outcome.trigger).toBeNull()
    expect(outcome.state.phase).toBe('discarding')
  })

  it('starts a new gesture after a pause', () => {
    let state = feed(createSpaceSwipeState(), SWIPE_STEP_PX, 0, 10, { reducedMotion: true }).state
    state = feed(createSpaceSwipeState(), SWIPE_STEP_PX, 0, 10, { reducedMotion: true }).state
    const outcome = feed(state, SWIPE_STEP_PX, 0, 20 + SWIPE_IDLE_MS, { reducedMotion: true })
    expect(outcome.trigger).toBe('next')
  })

  it('does nothing at the edge', () => {
    const outcome = feed(createSpaceSwipeState(), SWIPE_STEP_PX, 0, 10, { reducedMotion: true, canNext: false })
    expect(outcome.trigger).toBeNull()
    expect(outcome.state.phase).toBe('discarding')
  })
})

describe('wheel gestures', () => {
  function wheelFeed(state: SpaceSwipeState, deltaX: number, now: number, overrides: Partial<SpaceSwipeInput> = {}) {
    let wheelDeltaX = 120
    if (deltaX < 0) {
      wheelDeltaX = -120
    }
    return feed(state, deltaX, 0, now, { wheelDeltaX, ...overrides })
  }

  it('switches on the first click without any threshold or partial offset', () => {
    const outcome = wheelFeed(createSpaceSwipeState(), 4, 10)
    expect(outcome.trigger).toBe('next')
    expect(outcome.offset).toBe(0)
    expect(outcome.state.phase).toBe('discarding')
    expect(outcome.state.wheel).toBe(true)
  })

  it('recognises the click from wheelDeltaX even when deltaX is zero multiple', () => {
    const outcome = feed(createSpaceSwipeState(), 40, 0, 10, { wheelDeltaX: 0 })
    expect(outcome.trigger).toBe('next')
    expect(outcome.state.wheel).toBe(true)
  })

  it('recognises line mode as a wheel', () => {
    const outcome = feed(createSpaceSwipeState(), 1, 0, 10, { mode: 1, wheelDeltaX: 0 })
    expect(outcome.trigger).toBe('next')
    expect(outcome.state.wheel).toBe(true)
  })

  it('goes to the previous space on the opposite click', () => {
    const outcome = wheelFeed(createSpaceSwipeState(), -40, 10)
    expect(outcome.trigger).toBe('prev')
  })

  it('does nothing at the edge', () => {
    const outcome = wheelFeed(createSpaceSwipeState(), 40, 10, { canNext: false })
    expect(outcome.trigger).toBeNull()
    expect(outcome.state.phase).toBe('discarding')
  })

  it('ignores a burst of accelerating clicks', () => {
    let state = wheelFeed(createSpaceSwipeState(), 40, 10).state
    let outcome = wheelFeed(state, 60, 20)
    expect(outcome.trigger).toBeNull()
    state = outcome.state
    outcome = wheelFeed(state, 100, 30)
    expect(outcome.trigger).toBeNull()
    expect(outcome.state.phase).toBe('discarding')
  })

  it('switches again after the pause', () => {
    const first = wheelFeed(createSpaceSwipeState(), 40, 10)
    const second = wheelFeed(first.state, 40, 20 + SWIPE_IDLE_MS)
    expect(second.trigger).toBe('next')
  })

  it('discards the rest of the gesture when a touchpad value arrives', () => {
    let state = wheelFeed(createSpaceSwipeState(), 40, 10).state
    let outcome = feed(state, 15, 0, 30, { wheelDeltaX: 45 })
    expect(outcome.trigger).toBeNull()
    expect(outcome.state.ignoreRest).toBe(true)
    state = outcome.state
    outcome = wheelFeed(state, 40, 50)
    expect(outcome.trigger).toBeNull()
    outcome = wheelFeed(state, 40, 50 + SWIPE_IDLE_MS + 10)
    expect(outcome.trigger).toBe('next')
  })

  it('keeps a touchpad gesture touchpad after a 40px event with wheelDeltaX 120', () => {
    let state = feed(createSpaceSwipeState(), 5, 0, 10, { wheelDeltaX: 15 }).state
    expect(state.phase).toBe('pending')
    const outcome = feed(state, 40, 0, 20, { wheelDeltaX: 120 })
    expect(outcome.state.wheel).toBe(false)
    expect(outcome.state.phase).toBe('following')
    expect(outcome.trigger).toBeNull()
    expect(outcome.offset).toBe(45)
  })
})

describe('edge overscroll release', () => {
  it('releases a flicking edge pull within 250 ms and ignores a second pull', () => {
    let state = createSpaceSwipeState()
    const deltas = [-16, -14, -12, -10, -8, -6, -4, -2]
    let releasedAt = -1
    for (let index = 0; index < deltas.length; index += 1) {
      const now = index * 16
      const outcome = feed(state, deltas[index], 0, now, { canPrev: false, canNext: true })
      state = outcome.state
      expect(outcome.trigger).toBeNull()
      if (outcome.state.phase === 'discarding' && releasedAt < 0) {
        releasedAt = now
        expect(outcome.state.edgeBounce).toBe(true)
        break
      }
    }
    expect(releasedAt).toBeGreaterThanOrEqual(0)
    expect(releasedAt).toBeLessThanOrEqual(250)

    let second = feed(state, -20, 0, releasedAt + 60, { canPrev: false, canNext: true })
    expect(second.trigger).toBeNull()
    expect(second.state.phase).toBe('discarding')
    second = feed(second.state, -40, 0, releasedAt + 80, { canPrev: false, canNext: true })
    expect(second.trigger).toBeNull()
    expect(second.state.phase).toBe('discarding')
  })

  it('keeps the elastic pulled during a constant speed drag', () => {
    let state = createSpaceSwipeState()
    for (let index = 0; index < 10; index += 1) {
      const outcome = feed(state, -10, 0, index * 20, { canPrev: false, canNext: true })
      state = outcome.state
      expect(outcome.trigger).toBeNull()
      expect(outcome.state.phase).toBe('following')
    }
    expect(state.edgeBounce).toBe(false)
    expect(state.edgePeak).toBeGreaterThan(0)
  })

  it('starts a new gesture on a direction inversion during the edge bounce', () => {
    let state = createSpaceSwipeState()
    const deltas = [-16, -14, -12, -10, -8, -6, -4, -2]
    let releasedAt = -1
    for (let index = 0; index < deltas.length; index += 1) {
      const now = index * 16
      const outcome = feed(state, deltas[index], 0, now, { canPrev: false, canNext: true })
      state = outcome.state
      if (outcome.state.phase === 'discarding') {
        releasedAt = now
        break
      }
    }
    expect(releasedAt).toBeGreaterThanOrEqual(0)
    const opposite = feed(state, 12, 0, releasedAt + 40, { canPrev: false, canNext: true })
    expect(opposite.state.phase).toBe('following')
    expect(opposite.state.edgeBounce).toBe(false)
    expect(opposite.state.distance).toBe(12)
  })

  it('still releases a late event after the idle limit in the middle of the page', () => {
    const first = feed(createSpaceSwipeState(), 20, 0, 0)
    expect(first.state.phase).toBe('following')
    const late = feed(first.state, 5, 0, 500)
    expect(late.trigger).toBeNull()
    expect(late.state.phase).toBe('discarding')
    expect(late.offset).toBe(20)
  })
})

describe('discarding inertia', () => {
  function released(): SpaceSwipeState {
    const { state, lastAt } = dragTo(130, 4, 20)
    return finishSpaceSwipe(state, { now: lastAt + SWIPE_IDLE_MS, pageWidth: PAGE, canNext: true, canPrev: true }).state
  }

  it('swallows the remaining decaying events', () => {
    const state = released()
    const outcome = feed(state, 15, 0, 200)
    expect(outcome.trigger).toBeNull()
    expect(outcome.prevent).toBe(true)
    expect(outcome.state.phase).toBe('discarding')
  })

  it('recognises a new gesture when deltaX grows again', () => {
    const state = released()
    const outcome = feed(state, 120, 0, 200)
    expect(outcome.state.phase).toBe('following')
    expect(outcome.trigger).toBeNull()
    expect(outcome.state.distance).toBe(120)
  })

  it('recognises a new gesture when the direction flips', () => {
    const state = released()
    const outcome = feed(state, -10, 0, 200)
    expect(outcome.state.phase).toBe('following')
    expect(outcome.state.distance).toBe(-10)
  })

  it('recognises a new gesture after a pause', () => {
    const state = released()
    const outcome = feed(state, 10, 0, 200 + SWIPE_IDLE_MS, { reducedMotion: false })
    expect(outcome.state.phase).toBe('following')
    expect(outcome.state.distance).toBe(10)
  })

  it('tells inertia apart from a new gesture', () => {
    const state = released()
    expect(startsSpaceSwipe(state, input(15, 0, 200))).toBe(false)
    expect(startsSpaceSwipe(state, input(-10, 0, 200))).toBe(true)
    expect(startsSpaceSwipe(state, input(120, 0, 200))).toBe(true)
    expect(startsSpaceSwipe(state, input(10, 0, 200 + SWIPE_IDLE_MS))).toBe(true)
    expect(startsSpaceSwipe(state, input(10, 0, 200, { wheelDeltaX: 120 }))).toBe(false)
  })
})

describe('blocked gestures', () => {
  it('ignores the event and leaves the scroll alone', () => {
    const outcome = feed(createSpaceSwipeState(), 40, 0, 10, { blocked: true })
    expect(outcome.state.phase).toBe('idle')
    expect(outcome.prevent).toBe(false)
    expect(outcome.trigger).toBeNull()
  })
})

describe('wheel helpers', () => {
  it('normalizes line and page modes', () => {
    expect(normalizeSpaceWheelDelta(3, 1, PAGE)).toBe(48)
    expect(normalizeSpaceWheelDelta(1, 2, PAGE)).toBe(PAGE)
    expect(normalizeSpaceWheelDelta(12, 0, PAGE)).toBe(12)
  })

  it('tells wheel clicks from trackpad travel', () => {
    expect(isWheelWheelSample(0, 120, 40)).toBe(true)
    expect(isWheelWheelSample(0, -240, -80)).toBe(true)
    expect(isWheelWheelSample(0, 0, 40)).toBe(true)
    expect(isWheelWheelSample(0, 121, 40)).toBe(false)
    expect(isWheelWheelSample(0, 120, 0)).toBe(false)
    expect(isWheelWheelSample(1, 0, 1)).toBe(true)
    expect(isWheelWheelSample(1, 0, 0)).toBe(false)
  })
})
