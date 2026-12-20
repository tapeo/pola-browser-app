import { describe, expect, it } from 'vitest'
import { SIDEBAR_MOTION_CLOSE_MS, SIDEBAR_MOTION_OPEN_MS } from '@/shared/common/constants'
import { easeSwift, LayoutMotionController, scaledDuration } from './layoutMotion'

interface Clock {
  controller: LayoutMotionController
  advance(ms: number): void
  tick(): void
  scheduled(): boolean
  scheduleCount(): number
  frames(): number
}

function makeClock(): Clock {
  let now = 0
  let callback: (() => void) | null = null
  let schedules = 0
  let frames = 0
  const controller = new LayoutMotionController({
    now: () => now,
    schedule: (next) => {
      schedules += 1
      callback = next
      return () => {
        if (callback === next) {
          callback = null
        }
      }
    },
    onFrame: () => {
      frames += 1
    }
  })
  return {
    controller,
    advance(ms: number) {
      now += ms
    },
    tick() {
      const current = callback
      if (current) {
        current()
      }
    },
    scheduled() {
      return callback !== null
    },
    scheduleCount() {
      return schedules
    },
    frames() {
      return frames
    }
  }
}

describe('easeSwift', () => {
  it('has the right endpoints and rises monotonically', () => {
    expect(easeSwift(0)).toBe(0)
    expect(easeSwift(1)).toBe(1)
    let previous = 0
    for (let step = 1; step <= 10; step += 1) {
      const value = easeSwift(step / 10)
      expect(value).toBeGreaterThan(previous)
      previous = value
    }
  })
})

describe('scaledDuration', () => {
  it('uses the base duration for a full span', () => {
    expect(scaledDuration(0, 260, 260, SIDEBAR_MOTION_OPEN_MS)).toBe(200)
    expect(scaledDuration(0, 260, 260, SIDEBAR_MOTION_CLOSE_MS)).toBe(160)
  })

  it('scales down with the remaining distance and keeps the floor', () => {
    expect(scaledDuration(0, 1, 260, SIDEBAR_MOTION_CLOSE_MS)).toBe(80)
    expect(scaledDuration(0, 260, 260, 0)).toBe(0)
    expect(scaledDuration(0, 0, 260, 100)).toBe(0)
  })
})

describe('LayoutMotionController', () => {
  it('animates opening and closing and settles on the target', () => {
    const clock = makeClock()
    clock.controller.retarget('sidebar', 260, 260, SIDEBAR_MOTION_OPEN_MS)
    expect(clock.controller.isAnimating('sidebar')).toBe(true)
    expect(clock.controller.isClosing('sidebar')).toBe(false)
    expect(clock.controller.value('sidebar')).toBe(0)
    clock.advance(100)
    clock.tick()
    const mid = clock.controller.value('sidebar')
    expect(mid).toBeGreaterThan(0)
    expect(mid).toBeLessThan(260)
    clock.advance(100)
    clock.tick()
    expect(clock.controller.value('sidebar')).toBe(260)
    expect(clock.controller.isAnimating('sidebar')).toBe(false)
    expect(clock.controller.progress('sidebar')).toBe(1)

    clock.controller.retarget('sidebar', 0, 260, SIDEBAR_MOTION_CLOSE_MS)
    expect(clock.controller.isClosing('sidebar')).toBe(true)
    clock.advance(80)
    clock.tick()
    expect(clock.controller.value('sidebar')).toBeGreaterThan(0)
    expect(clock.controller.value('sidebar')).toBeLessThan(260)
    clock.advance(80)
    clock.tick()
    expect(clock.controller.value('sidebar')).toBe(0)
    expect(clock.controller.isAnimating('sidebar')).toBe(false)
    expect(clock.controller.progress('sidebar')).toBe(0)
  })

  it('does not emit a frame when the rounded pixel value has not changed', () => {
    const clock = makeClock()
    clock.controller.retarget('sidebar', 260, 260, SIDEBAR_MOTION_OPEN_MS)
    const start = clock.frames()
    clock.tick()
    expect(clock.frames()).toBe(start)
    clock.advance(100)
    clock.tick()
    const afterChange = clock.frames()
    expect(afterChange).toBe(start + 1)
    clock.tick()
    expect(clock.frames()).toBe(afterChange)
  })

  it('retargets from the current value on a mid-flight reversal', () => {
    const clock = makeClock()
    clock.controller.retarget('sidebar', 260, 260, SIDEBAR_MOTION_OPEN_MS)
    clock.advance(80)
    clock.tick()
    const mid = clock.controller.value('sidebar')
    expect(mid).toBeGreaterThan(0)
    clock.controller.retarget('sidebar', 0, 260, SIDEBAR_MOTION_CLOSE_MS)
    expect(clock.controller.isClosing('sidebar')).toBe(true)
    expect(clock.controller.isAnimating('sidebar')).toBe(true)
    clock.advance(400)
    clock.tick()
    expect(clock.controller.value('sidebar')).toBe(0)
    expect(clock.controller.isAnimating('sidebar')).toBe(false)
  })

  it('runs sidebar and panel on one shared timer', () => {
    const clock = makeClock()
    clock.controller.retarget('sidebar', 260, 260, SIDEBAR_MOTION_OPEN_MS)
    clock.controller.retarget('panel', 300, 300, SIDEBAR_MOTION_OPEN_MS)
    expect(clock.scheduleCount()).toBe(1)
    clock.advance(200)
    clock.tick()
    expect(clock.controller.value('sidebar')).toBe(260)
    expect(clock.controller.value('panel')).toBe(300)
    expect(clock.controller.isAnimating('sidebar')).toBe(false)
    expect(clock.controller.isAnimating('panel')).toBe(false)
    expect(clock.scheduled()).toBe(false)
  })

  it('snaps one track or all tracks', () => {
    const clock = makeClock()
    clock.controller.retarget('sidebar', 260, 260, SIDEBAR_MOTION_OPEN_MS)
    clock.controller.retarget('panel', 300, 300, SIDEBAR_MOTION_OPEN_MS)
    clock.controller.snap('sidebar', 260, 260)
    expect(clock.controller.value('sidebar')).toBe(260)
    expect(clock.controller.target('sidebar')).toBe(260)
    expect(clock.controller.isAnimating('sidebar')).toBe(false)
    expect(clock.controller.progress('sidebar')).toBe(1)
    expect(clock.controller.isAnimating('panel')).toBe(true)
    clock.controller.snapAll()
    expect(clock.controller.value('panel')).toBe(300)
    expect(clock.controller.isAnimating('panel')).toBe(false)
    expect(clock.scheduled()).toBe(false)
  })

  it('snaps when motion is instant', () => {
    const controller = new LayoutMotionController({ isInstant: () => true })
    controller.retarget('sidebar', 260, 260, SIDEBAR_MOTION_OPEN_MS)
    expect(controller.value('sidebar')).toBe(260)
    expect(controller.target('sidebar')).toBe(260)
    expect(controller.isAnimating('sidebar')).toBe(false)
  })

  it('stops an active animation without moving the value', () => {
    const clock = makeClock()
    clock.controller.retarget('sidebar', 260, 260, SIDEBAR_MOTION_OPEN_MS)
    clock.advance(80)
    clock.tick()
    const mid = clock.controller.value('sidebar')
    clock.controller.stop()
    expect(clock.controller.value('sidebar')).toBe(mid)
    expect(clock.controller.isAnimating('sidebar')).toBe(false)
    expect(clock.scheduled()).toBe(false)
  })
})
