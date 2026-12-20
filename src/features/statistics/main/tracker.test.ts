import { describe, expect, it } from 'vitest'
import { MAX_SETTLE_GAP_MS, Tracker, type TrackerSnapshot } from './tracker'

function setup() {
  let now = 0
  let today = '2026-12-17'
  let snapshot: TrackerSnapshot | null = { counting: true, profileId: 'p1', host: 'example.com' }
  const tracker = new Tracker({
    monotonicNow: () => now,
    today: () => today,
    snapshot: () => snapshot
  })
  return {
    tracker,
    advance(ms: number) {
      now += ms
    },
    setSnapshot(next: TrackerSnapshot | null) {
      snapshot = next
    },
    setToday(next: string) {
      today = next
    }
  }
}

describe('Tracker', () => {
  it('credits only intervals that were counting', () => {
    const ctx = setup()
    ctx.tracker.settle()
    expect(ctx.tracker.drain()).toEqual({})
    ctx.advance(5000)
    ctx.tracker.settle()
    expect(ctx.tracker.drain()).toEqual({ p1: { '2026-12-17': { 'example.com': { ms: 5000, visits: 0 } } } })
  })

  it('does not credit while the snapshot is not counting', () => {
    const ctx = setup()
    ctx.setSnapshot(null)
    ctx.advance(5000)
    ctx.tracker.settle()
    ctx.advance(5000)
    ctx.tracker.settle()
    expect(ctx.tracker.drain()).toEqual({})
  })

  it('clamps a long gap such as sleep to ten seconds', () => {
    const ctx = setup()
    ctx.tracker.settle()
    ctx.advance(120000)
    ctx.tracker.settle()
    const pending = ctx.tracker.drain()
    expect(pending.p1['2026-12-17']['example.com'].ms).toBe(MAX_SETTLE_GAP_MS)
  })

  it('credits the previous host when the active host changes', () => {
    const ctx = setup()
    ctx.tracker.settle()
    ctx.advance(4000)
    ctx.setSnapshot({ counting: true, profileId: 'p1', host: 'other.com' })
    ctx.tracker.settle()
    ctx.advance(3000)
    ctx.tracker.settle()
    const hosts = ctx.tracker.drain().p1['2026-12-17']
    expect(hosts['example.com'].ms).toBe(4000)
    expect(hosts['other.com'].ms).toBe(3000)
  })

  it('drops the gap after pause until the next snapshot', () => {
    const ctx = setup()
    ctx.tracker.settle()
    ctx.advance(3000)
    ctx.tracker.pause()
    ctx.advance(30000)
    ctx.tracker.settle()
    expect(ctx.tracker.drain()).toEqual({})
    ctx.advance(2000)
    ctx.tracker.settle()
    expect(ctx.tracker.drain().p1['2026-12-17']['example.com'].ms).toBe(2000)
  })

  it('counts visits on the current day and removes deleted profiles', () => {
    const ctx = setup()
    ctx.tracker.addVisit('p1', 'example.com')
    ctx.tracker.addVisit('p2', 'other.com')
    ctx.setToday('2026-12-18')
    ctx.tracker.addVisit('p1', 'example.com')
    ctx.tracker.deleteProfile('p2')
    const pending = ctx.tracker.drain()
    expect(pending.p1['2026-12-17']['example.com'].visits).toBe(1)
    expect(pending.p1['2026-12-18']['example.com'].visits).toBe(1)
    expect(pending.p2).toBeUndefined()
  })
})
