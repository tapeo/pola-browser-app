import { describe, expect, it } from 'vitest'
import { ReaderStates } from './state'

describe('reader tab states', () => {
  it('starts idle and reports only real changes', () => {
    const states = new ReaderStates()
    expect(states.get(1)).toEqual({ available: false, open: false })
    expect(states.report(1, { available: false, open: false })).toBe(false)
    expect(states.report(1, { available: true, open: false })).toBe(true)
    expect(states.report(1, { available: true, open: false })).toBe(false)
    expect(states.report(1, { available: true, open: true })).toBe(true)
  })

  it('ignores a malformed report', () => {
    const states = new ReaderStates()
    states.report(1, { available: true, open: false })
    expect(states.report(1, { available: true })).toBe(false)
    expect(states.get(1)).toEqual({ available: true, open: false })
  })

  it('resets one tab without touching the others', () => {
    const states = new ReaderStates()
    states.report(1, { available: true, open: true })
    states.report(2, { available: true, open: false })
    expect(states.reset(1)).toBe(true)
    expect(states.reset(1)).toBe(false)
    expect(states.get(1)).toEqual({ available: false, open: false })
    expect(states.get(2)).toEqual({ available: true, open: false })
  })
})
