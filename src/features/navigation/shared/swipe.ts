export type SwipeDirection = 'back' | 'forward'

export const SWIPE_CHANNEL = 'pola:navigation:swipe'
export const SWIPE_THRESHOLD = 100
export const SWIPE_IDLE_MS = 180

export interface SwipeTracker {
  lastAt: number
  distance: number
  direction: SwipeDirection | null
  fired: boolean
}

export interface SwipeWheelInput {
  deltaX: number
  deltaY: number
  now: number
  blocked: boolean
  canScroll: boolean
}

export interface SwipeStep {
  tracker: SwipeTracker
  trigger: SwipeDirection | null
  handled: boolean
}

function createTracker(now: number): SwipeTracker {
  return { lastAt: now, distance: 0, direction: null, fired: false }
}

export function createSwipeTracker(): SwipeTracker {
  return createTracker(0)
}

function horizontalDirection(input: SwipeWheelInput): SwipeDirection | null {
  if (input.deltaX === 0) {
    return null
  }
  if (Math.abs(input.deltaX) <= Math.abs(input.deltaY)) {
    return null
  }
  if (input.deltaX < 0) {
    return 'back'
  }
  return 'forward'
}

export function trackSwipeWheel(previous: SwipeTracker, input: SwipeWheelInput): SwipeStep {
  let tracker = previous
  if (input.now - previous.lastAt > SWIPE_IDLE_MS) {
    tracker = createTracker(input.now)
  }
  const direction = horizontalDirection(input)
  if (input.blocked || input.canScroll || direction === null) {
    return { tracker: createTracker(input.now), trigger: null, handled: false }
  }
  if (tracker.direction !== direction) {
    tracker = { lastAt: input.now, distance: 0, direction, fired: false }
  }
  if (tracker.fired) {
    return { tracker: { ...tracker, lastAt: input.now }, trigger: null, handled: true }
  }
  const distance = tracker.distance + Math.abs(input.deltaX)
  tracker = { ...tracker, lastAt: input.now, distance }
  if (distance >= SWIPE_THRESHOLD) {
    return { tracker: { ...tracker, fired: true }, trigger: direction, handled: true }
  }
  return { tracker, trigger: null, handled: true }
}

export function normalizeWheelDelta(delta: number, mode: number, pageSize: number): number {
  if (mode === 1) {
    return delta * 16
  }
  if (mode === 2) {
    return delta * pageSize
  }
  return delta
}
