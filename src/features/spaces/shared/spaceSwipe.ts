export type SpaceSwipePhase = 'idle' | 'pending' | 'following' | 'vertical' | 'discarding'
export type SpaceSwipeDirection = 'next' | 'prev'

export const SWIPE_START_PX = 8
export const SWIPE_AXIS_RATIO = 1.35
export const SWIPE_IDLE_MS = 120
export const SWIPE_STEP_PX = 40
export const SWIPE_PAGE_HALF = 0.5
export const SWIPE_VELOCITY_WINDOW_MS = 150
export const SWIPE_FLICK_VELOCITY = 0.35
export const SWIPE_ELASTIC_RATIO = 0.35
export const SWIPE_ELASTIC_MAX_PX = 72
export const SWIPE_INERTIA_GROWTH = 1.3
export const SWIPE_WHEEL_COOLDOWN_MS = 250
export const SWIPE_WHEEL_LINES_DELTA = 120
export const SWIPE_EDGE_VELOCITY_WINDOW_MS = 64
export const SWIPE_EDGE_MIN_SAMPLE_MS = 32
export const SWIPE_EDGE_MIN_VELOCITY = 0.3
export const SWIPE_EDGE_RELEASE_RATIO = 0.7

const SAMPLE_KEEP_MS = 300

export interface SpaceSwipeSample {
  at: number
  distance: number
}

export interface SpaceSwipeState {
  phase: SpaceSwipePhase
  lastAt: number
  travelX: number
  travelY: number
  distance: number
  samples: SpaceSwipeSample[]
  wheel: boolean
  step: boolean
  ignoreRest: boolean
  edgeBounce: boolean
  edgePeak: number
  discardSign: number
  lastDeltaX: number
  lastAbsX: number
}

export interface SpaceSwipeInput {
  deltaX: number
  deltaY: number
  wheelDeltaX: number
  now: number
  mode: number
  pageWidth: number
  reducedMotion: boolean
  blocked: boolean
  canNext: boolean
  canPrev: boolean
}

export interface SpaceSwipeOutcome {
  state: SpaceSwipeState
  prevent: boolean
  offset: number
  trigger: SpaceSwipeDirection | null
}

export interface SpaceSwipeFinishOptions {
  now: number
  pageWidth: number
  canNext: boolean
  canPrev: boolean
}

export interface SpaceSwipeRelease {
  state: SpaceSwipeState
  target: SpaceSwipeDirection | null
}

function emptyState(now: number): SpaceSwipeState {
  return {
    phase: 'idle',
    lastAt: now,
    travelX: 0,
    travelY: 0,
    distance: 0,
    samples: [],
    wheel: false,
    step: false,
    ignoreRest: false,
    edgeBounce: false,
    edgePeak: 0,
    discardSign: 0,
    lastDeltaX: 0,
    lastAbsX: 0
  }
}

export function createSpaceSwipeState(): SpaceSwipeState {
  return emptyState(0)
}

export function normalizeSpaceWheelDelta(delta: number, mode: number, pageWidth: number): number {
  if (mode === 1) {
    return delta * 16
  }
  if (mode === 2) {
    return delta * pageWidth
  }
  return delta
}

export function isWheelWheelSample(mode: number, wheelDeltaX: number, deltaX: number): boolean {
  if (deltaX === 0) {
    return false
  }
  if (mode !== 0) {
    return true
  }
  if (!Number.isFinite(wheelDeltaX)) {
    return false
  }
  return wheelDeltaX % SWIPE_WHEEL_LINES_DELTA === 0
}

function directionSign(distance: number): number {
  if (distance > 0) {
    return 1
  }
  if (distance < 0) {
    return -1
  }
  return 0
}

function directionOf(distance: number): SpaceSwipeDirection | null {
  if (distance > 0) {
    return 'next'
  }
  if (distance < 0) {
    return 'prev'
  }
  return null
}

function directionAllowed(direction: SpaceSwipeDirection, canNext: boolean, canPrev: boolean): boolean {
  if (direction === 'next') {
    return canNext
  }
  return canPrev
}

function softResist(raw: number): number {
  const pulled = raw * SWIPE_ELASTIC_RATIO
  return pulled / (1 + pulled / SWIPE_ELASTIC_MAX_PX)
}

export function elasticSpaceOffset(distance: number, pageWidth: number, canNext: boolean, canPrev: boolean): number {
  if (distance > 0 && !canNext) {
    return softResist(distance)
  }
  if (distance < 0 && !canPrev) {
    return -softResist(-distance)
  }
  return Math.max(-pageWidth, Math.min(pageWidth, distance))
}

function discardState(previous: SpaceSwipeState, sign: number, now: number): SpaceSwipeState {
  return {
    ...previous,
    phase: 'discarding',
    lastAt: now,
    travelX: 0,
    travelY: 0,
    distance: 0,
    samples: [],
    discardSign: sign
  }
}

function freshGesture(previous: SpaceSwipeState, input: SpaceSwipeInput, wheel: boolean): SpaceSwipeState {
  return {
    ...emptyState(input.now),
    wheel,
    step: input.reducedMotion || wheel,
    lastDeltaX: previous.lastDeltaX,
    lastAbsX: previous.lastAbsX
  }
}

export function swipeVelocity(samples: readonly SpaceSwipeSample[], now: number): number {
  if (samples.length < 2) {
    return 0
  }
  const latest = samples[samples.length - 1]
  const cutoff = Math.min(latest.at, now) - SWIPE_VELOCITY_WINDOW_MS
  let reference = latest
  for (let index = samples.length - 2; index >= 0; index -= 1) {
    const sample = samples[index]
    if (sample.at >= cutoff) {
      reference = sample
      continue
    }
    break
  }
  const span = latest.at - reference.at
  if (span <= 0) {
    return 0
  }
  return (latest.distance - reference.distance) / span
}

function settlesInStep(state: SpaceSwipeState): boolean {
  if (!state.wheel) {
    return Math.abs(state.distance) >= SWIPE_STEP_PX
  }
  return state.distance !== 0
}

function settleFollowing(
  state: SpaceSwipeState,
  input: SpaceSwipeInput,
  pageWidth: number
): SpaceSwipeOutcome {
  const sign = directionSign(state.distance)
  if (state.step) {
    if (!settlesInStep(state)) {
      return { state, prevent: true, offset: 0, trigger: null }
    }
    const direction = directionOf(state.distance)
    let trigger: SpaceSwipeDirection | null = null
    if (direction && directionAllowed(direction, input.canNext, input.canPrev)) {
      trigger = direction
    }
    const discarded = discardState(state, sign, input.now)
    return { state: discarded, prevent: true, offset: 0, trigger }
  }
  const direction = directionOf(state.distance)
  const allowed = direction !== null && directionAllowed(direction, input.canNext, input.canPrev)
  if (direction && Math.abs(state.distance) >= pageWidth && allowed) {
    const discarded = discardState(state, sign, input.now)
    return { state: discarded, prevent: true, offset: sign * pageWidth, trigger: direction }
  }
  const offset = elasticSpaceOffset(state.distance, pageWidth, input.canNext, input.canPrev)
  if (direction === null || allowed) {
    return { state: { ...state, edgePeak: 0 }, prevent: true, offset, trigger: null }
  }
  const velocity = edgeSwipeVelocity(state.samples)
  if (velocity === null) {
    return { state, prevent: true, offset, trigger: null }
  }
  let peak = state.edgePeak
  const along = velocity * sign
  if (along > peak) {
    peak = along
  }
  if (peak >= SWIPE_EDGE_MIN_VELOCITY && along < peak * SWIPE_EDGE_RELEASE_RATIO) {
    const discarded = discardState({ ...state, edgePeak: peak }, sign, input.now)
    return { state: { ...discarded, edgeBounce: true }, prevent: true, offset, trigger: null }
  }
  return { state: { ...state, edgePeak: peak }, prevent: true, offset, trigger: null }
}

export function edgeSwipeVelocity(samples: readonly SpaceSwipeSample[]): number | null {
  if (samples.length < 2) {
    return null
  }
  const latest = samples[samples.length - 1]
  const cutoff = latest.at - SWIPE_EDGE_VELOCITY_WINDOW_MS
  let reference = latest
  for (let index = samples.length - 2; index >= 0; index -= 1) {
    const sample = samples[index]
    if (sample.at >= cutoff) {
      reference = sample
      continue
    }
    break
  }
  const span = latest.at - reference.at
  if (span < SWIPE_EDGE_MIN_SAMPLE_MS) {
    return null
  }
  return (latest.distance - reference.distance) / span
}

function appendSample(samples: readonly SpaceSwipeSample[], sample: SpaceSwipeSample): SpaceSwipeSample[] {
  const next = [...samples, sample]
  return next.filter((item) => sample.at - item.at <= SAMPLE_KEEP_MS)
}

function advanceFollowing(
  previous: SpaceSwipeState,
  deltaX: number,
  input: SpaceSwipeInput,
  pageWidth: number
): SpaceSwipeOutcome {
  const distance = previous.distance + deltaX
  const samples = appendSample(previous.samples, { at: input.now, distance })
  const state: SpaceSwipeState = {
    ...previous,
    lastAt: input.now,
    distance,
    samples,
    lastDeltaX: deltaX,
    lastAbsX: Math.abs(deltaX)
  }
  return settleFollowing(state, input, pageWidth)
}

function releaseIfExpired(previous: SpaceSwipeState, input: SpaceSwipeInput, pageWidth: number): SpaceSwipeOutcome | null {
  if (previous.phase !== 'following') {
    return null
  }
  if (input.now - previous.lastAt <= SWIPE_IDLE_MS) {
    return null
  }
  const offset = elasticSpaceOffset(previous.distance, pageWidth, input.canNext, input.canPrev)
  const release = finishSpaceSwipe(previous, {
    now: previous.lastAt,
    pageWidth,
    canNext: input.canNext,
    canPrev: input.canPrev
  })
  return { state: release.state, prevent: true, offset, trigger: release.target }
}

function newGestureWanted(previous: SpaceSwipeState, deltaX: number, deltaY: number, now: number): boolean {
  if (deltaX === 0 || Math.abs(deltaX) <= Math.abs(deltaY)) {
    return false
  }
  if (previous.phase === 'idle') {
    return true
  }
  if (now - previous.lastAt > SWIPE_IDLE_MS) {
    return true
  }
  if (previous.phase !== 'discarding') {
    return false
  }
  if (previous.wheel) {
    return false
  }
  const sign = directionSign(deltaX)
  const opposite = sign !== 0 && sign !== previous.discardSign
  if (previous.edgeBounce) {
    return opposite
  }
  const growing = Math.abs(deltaX) > previous.lastAbsX * SWIPE_INERTIA_GROWTH + 1
  return opposite || growing
}

function handleDiscarding(previous: SpaceSwipeState, input: SpaceSwipeInput, deltaX: number, deltaY: number): SpaceSwipeOutcome | null {
  if (newGestureWanted(previous, deltaX, deltaY, input.now)) {
    return null
  }
  const state: SpaceSwipeState = {
    ...previous,
    lastAt: input.now,
    lastDeltaX: deltaX,
    lastAbsX: Math.abs(deltaX)
  }
  return { state, prevent: previous.discardSign !== 0 || previous.wheel, offset: 0, trigger: null }
}

function startFollowing(previous: SpaceSwipeState, input: SpaceSwipeInput, pageWidth: number): SpaceSwipeOutcome {
  const state: SpaceSwipeState = {
    ...previous,
    phase: 'following',
    lastAt: input.now,
    distance: previous.travelX,
    samples: [{ at: input.now, distance: previous.travelX }],
    lastDeltaX: previous.travelX,
    lastAbsX: Math.abs(previous.travelX)
  }
  return settleFollowing(state, input, pageWidth)
}

export function startsSpaceSwipe(state: SpaceSwipeState, input: SpaceSwipeInput): boolean {
  if (input.blocked) {
    return false
  }
  const pageWidth = Math.max(1, input.pageWidth)
  const deltaX = normalizeSpaceWheelDelta(input.deltaX, input.mode, pageWidth)
  const deltaY = normalizeSpaceWheelDelta(input.deltaY, input.mode, pageWidth)
  if (isWheelWheelSample(input.mode, input.wheelDeltaX, input.deltaX)) {
    return false
  }
  return newGestureWanted(state, deltaX, deltaY, input.now)
}

export function feedSpaceSwipe(previous: SpaceSwipeState, input: SpaceSwipeInput): SpaceSwipeOutcome {
  if (input.blocked) {
    return { state: emptyState(input.now), prevent: false, offset: 0, trigger: null }
  }
  const pageWidth = Math.max(1, input.pageWidth)
  const deltaX = normalizeSpaceWheelDelta(input.deltaX, input.mode, pageWidth)
  const deltaY = normalizeSpaceWheelDelta(input.deltaY, input.mode, pageWidth)
  const wheelSample = isWheelWheelSample(input.mode, input.wheelDeltaX, input.deltaX)
  const expired = releaseIfExpired(previous, input, pageWidth)
  if (expired) {
    return expired
  }
  let state = previous
  if (state.phase !== 'idle' && input.now - state.lastAt > SWIPE_IDLE_MS) {
    state = emptyState(input.now)
  }
  if (state.ignoreRest) {
    return {
      state: { ...state, lastAt: input.now, lastDeltaX: deltaX, lastAbsX: Math.abs(deltaX) },
      prevent: true,
      offset: 0,
      trigger: null
    }
  }
  if (state.phase !== 'idle' && state.wheel && !wheelSample && input.mode === 0) {
    return {
      state: { ...state, ignoreRest: true, lastAt: input.now, lastDeltaX: deltaX, lastAbsX: Math.abs(deltaX) },
      prevent: true,
      offset: 0,
      trigger: null
    }
  }
  if (state.phase === 'discarding') {
    const outgoing = handleDiscarding(state, input, deltaX, deltaY)
    if (outgoing) {
      return outgoing
    }
    state = freshGesture(state, input, wheelSample)
  }
  if (state.phase === 'idle') {
    state = { ...emptyState(input.now), wheel: wheelSample, step: input.reducedMotion || wheelSample }
  } else if (state.phase === 'pending') {
    state = { ...state, step: state.step || input.reducedMotion }
  }
  if (state.phase === 'vertical') {
    return { state: { ...state, lastAt: input.now }, prevent: false, offset: 0, trigger: null }
  }
  if (state.phase === 'following') {
    return advanceFollowing(state, deltaX, input, pageWidth)
  }
  const travelX = state.travelX + deltaX
  const travelY = state.travelY + deltaY
  if (state.wheel && wheelSample && travelX !== 0) {
    return startFollowing({ ...state, travelX, travelY }, input, pageWidth)
  }
  const absX = Math.abs(travelX)
  const absY = Math.abs(travelY)
  if (absX >= SWIPE_START_PX && absX >= SWIPE_AXIS_RATIO * absY) {
    return startFollowing({ ...state, travelX, travelY }, input, pageWidth)
  }
  if (absY >= SWIPE_START_PX && absY > absX) {
    const vertical: SpaceSwipeState = { ...state, phase: 'vertical', lastAt: input.now, travelX, travelY }
    return { state: vertical, prevent: false, offset: 0, trigger: null }
  }
  const pending: SpaceSwipeState = {
    ...state,
    phase: 'pending',
    lastAt: input.now,
    travelX,
    travelY,
    lastDeltaX: deltaX,
    lastAbsX: Math.abs(deltaX)
  }
  const leaningHorizontal = absX > absY && deltaX !== 0
  return { state: pending, prevent: leaningHorizontal, offset: 0, trigger: null }
}

export function finishSpaceSwipe(previous: SpaceSwipeState, options: SpaceSwipeFinishOptions): SpaceSwipeRelease {
  if (previous.phase !== 'following') {
    if (previous.phase === 'idle') {
      return { state: previous, target: null }
    }
    return { state: emptyState(options.now), target: null }
  }
  const pageWidth = Math.max(1, options.pageWidth)
  const direction = directionOf(previous.distance)
  const allowed = direction !== null && directionAllowed(direction, options.canNext, options.canPrev)
  const pastHalf = Math.abs(previous.distance) >= pageWidth * SWIPE_PAGE_HALF
  const velocity = swipeVelocity(previous.samples, options.now)
  const flicking = Math.abs(velocity) >= SWIPE_FLICK_VELOCITY && directionSign(velocity) === directionSign(previous.distance)
  let target: SpaceSwipeDirection | null = null
  if (allowed && direction !== null && (pastHalf || flicking)) {
    target = direction
  }
  let sign = directionSign(previous.distance)
  if (sign === 0) {
    sign = directionSign(previous.lastDeltaX)
  }
  return { state: discardState(previous, sign, options.now), target }
}
