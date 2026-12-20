import { SIDEBAR_MOTION_FRAME_MS, SIDEBAR_MOTION_MIN_RETARGET_MS } from '@/shared/common/constants'

export interface LayoutMotionOptions {
  now?: () => number
  schedule?: (callback: () => void, ms: number) => () => void
  isInstant?: () => boolean
  onFrame?: () => void
}

export type MotionTrackName = 'sidebar' | 'panel'

interface Track {
  value: number
  target: number
  fullSpan: number
  from: number
  start: number
  duration: number
  animating: boolean
  closing: boolean
}

const TRACK_NAMES: MotionTrackName[] = ['sidebar', 'panel']

function makeTrack(): Track {
  return {
    value: 0,
    target: 0,
    fullSpan: 0,
    from: 0,
    start: 0,
    duration: 0,
    animating: false,
    closing: false
  }
}

function defaultSchedule(callback: () => void, ms: number): () => void {
  const id = setInterval(callback, ms)
  return () => {
    clearInterval(id)
  }
}

function bezierCoordinate(t: number, p1: number, p2: number): number {
  const inverse = 1 - t
  return 3 * inverse * inverse * t * p1 + 3 * inverse * t * t * p2 + t * t * t
}

export function easeSwift(progress: number): number {
  if (progress <= 0) {
    return 0
  }
  if (progress >= 1) {
    return 1
  }
  let low = 0
  let high = 1
  let t = progress
  for (let index = 0; index < 24; index += 1) {
    const x = bezierCoordinate(t, 0.2, 0.2)
    if (Math.abs(x - progress) < 0.0001) {
      break
    }
    if (x < progress) {
      low = t
    } else {
      high = t
    }
    t = (low + high) / 2
  }
  return bezierCoordinate(t, 0.8, 1)
}

export function scaledDuration(from: number, to: number, fullSpan: number, baseMs: number): number {
  const distance = Math.abs(to - from)
  if (distance <= 0 || fullSpan <= 0 || baseMs <= 0) {
    return 0
  }
  let ratio = distance / fullSpan
  if (ratio > 1) {
    ratio = 1
  }
  const scaled = Math.round(baseMs * Math.sqrt(ratio))
  if (scaled < SIDEBAR_MOTION_MIN_RETARGET_MS) {
    return SIDEBAR_MOTION_MIN_RETARGET_MS
  }
  return scaled
}

export class LayoutMotionController {
  private tracks: Record<MotionTrackName, Track> = {
    sidebar: makeTrack(),
    panel: makeTrack()
  }
  private cancelTimer: (() => void) | null = null
  private now: () => number
  private schedule: (callback: () => void, ms: number) => () => void
  private isInstant: () => boolean
  private onFrame: () => void

  constructor(options?: LayoutMotionOptions) {
    this.now = options?.now ?? (() => Date.now())
    this.schedule = options?.schedule ?? defaultSchedule
    this.isInstant = options?.isInstant ?? (() => false)
    this.onFrame = options?.onFrame ?? (() => undefined)
  }

  configure(options?: LayoutMotionOptions): void {
    if (options?.now) {
      this.now = options.now
    }
    if (options?.schedule) {
      this.schedule = options.schedule
    }
    if (options?.isInstant) {
      this.isInstant = options.isInstant
    }
    if (options?.onFrame) {
      this.onFrame = options.onFrame
    }
  }

  value(name: MotionTrackName): number {
    return this.tracks[name].value
  }

  target(name: MotionTrackName): number {
    return this.tracks[name].target
  }

  fullSpan(name: MotionTrackName): number {
    return this.tracks[name].fullSpan
  }

  progress(name: MotionTrackName): number {
    const track = this.tracks[name]
    if (track.fullSpan <= 0) {
      if (track.value > 0) {
        return 1
      }
      return 0
    }
    let value = track.value / track.fullSpan
    if (value < 0) {
      value = 0
    }
    if (value > 1) {
      value = 1
    }
    return value
  }

  isAnimating(name: MotionTrackName): boolean {
    return this.tracks[name].animating
  }

  isClosing(name: MotionTrackName): boolean {
    return this.tracks[name].closing
  }

  updateSpan(name: MotionTrackName, fullSpan: number): void {
    if (fullSpan <= 0) {
      return
    }
    this.tracks[name].fullSpan = fullSpan
  }

  retarget(name: MotionTrackName, target: number, fullSpan: number, baseMs: number): void {
    const track = this.tracks[name]
    let span = fullSpan
    if (span <= 0) {
      span = Math.max(track.fullSpan, track.value, target)
    } else if (target > 0) {
      span = Math.max(span, target)
    }
    track.fullSpan = span
    if (target === track.value) {
      track.target = target
      track.from = target
      track.duration = 0
      track.animating = false
      track.closing = false
      this.cancelIfIdle()
      return
    }
    const duration = this.isInstant() ? 0 : scaledDuration(track.value, target, span, baseMs)
    track.target = target
    if (duration <= 0) {
      track.value = target
      track.from = target
      track.start = this.now()
      track.duration = 0
      track.animating = false
      track.closing = false
      this.cancelIfIdle()
      return
    }
    track.from = track.value
    track.start = this.now()
    track.duration = duration
    track.animating = true
    track.closing = target < track.from
    this.ensureTimer()
  }

  snap(name: MotionTrackName, value: number, fullSpan: number): void {
    const track = this.tracks[name]
    let span = fullSpan
    if (span <= 0) {
      span = Math.max(track.fullSpan, track.value, track.target, value)
    } else if (value > 0) {
      span = Math.max(span, value)
    }
    track.value = value
    track.target = value
    track.from = value
    track.start = this.now()
    track.duration = 0
    track.animating = false
    track.closing = false
    track.fullSpan = span
    this.cancelIfIdle()
  }

  snapAll(): void {
    for (const name of TRACK_NAMES) {
      const track = this.tracks[name]
      this.snap(name, track.target, track.fullSpan)
    }
  }

  stop(): void {
    this.cancelTimer?.()
    this.cancelTimer = null
    for (const name of TRACK_NAMES) {
      const track = this.tracks[name]
      track.animating = false
      track.closing = false
    }
  }

  private cancelIfIdle(): void {
    if (this.tracks.sidebar.animating || this.tracks.panel.animating) {
      return
    }
    this.cancelTimer?.()
    this.cancelTimer = null
  }

  private ensureTimer(): void {
    if (this.cancelTimer) {
      return
    }
    this.cancelTimer = this.schedule(() => {
      this.tick()
    }, SIDEBAR_MOTION_FRAME_MS)
  }

  private tick(): void {
    const now = this.now()
    let changed = false
    let anyAnimating = false
    for (const name of TRACK_NAMES) {
      const track = this.tracks[name]
      if (!track.animating) {
        continue
      }
      let ratio = 1
      if (track.duration > 0) {
        ratio = (now - track.start) / track.duration
      }
      if (ratio >= 1) {
        if (track.value !== track.target) {
          track.value = track.target
          changed = true
        }
        track.animating = false
        track.closing = false
        changed = true
        continue
      }
      if (ratio < 0) {
        ratio = 0
      }
      const eased = easeSwift(ratio)
      const next = Math.round(track.from + (track.target - track.from) * eased)
      if (next !== track.value) {
        track.value = next
        changed = true
      }
      anyAnimating = true
    }
    if (!anyAnimating) {
      this.cancelTimer?.()
      this.cancelTimer = null
    }
    if (changed) {
      this.onFrame()
    }
    if (anyAnimating) {
      this.ensureTimer()
    }
  }
}
