import { describe, expect, it } from 'vitest'
import { bounceScaleForPressScale, parseMotionNumber, parseMotionTime } from './motion'

describe('motion helpers', () => {
  it('parses CSS times in ms and seconds', () => {
    expect(parseMotionTime('120ms')).toBe(120)
    expect(parseMotionTime('0.2s')).toBe(200)
    expect(parseMotionTime(' 16ms ')).toBe(16)
    expect(parseMotionTime('')).toBe(0)
    expect(parseMotionTime('nope')).toBe(0)
  })

  it('parses CSS numbers', () => {
    expect(parseMotionNumber('0.94')).toBe(0.94)
    expect(parseMotionNumber('')).toBeNull()
    expect(parseMotionNumber('var(--press-scale)')).toBeNull()
  })

  it('keeps the click bounce within a 1% shrink and disables it at press-scale 1', () => {
    expect(bounceScaleForPressScale(1)).toBe(1)
    expect(bounceScaleForPressScale(0.97)).toBe(0.99)
    expect(bounceScaleForPressScale(0.94)).toBe(0.99)
    expect(bounceScaleForPressScale(0.85)).toBe(0.99)
    expect(bounceScaleForPressScale(0.995)).toBe(0.995)
    expect(bounceScaleForPressScale(Number.NaN)).toBe(0.99)
  })
})
