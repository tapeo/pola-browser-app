import { describe, expect, it } from 'vitest'
import { selectionMotion } from './selectionMotion'

const row = { top: 0, left: 0, width: 240, height: 32 }

describe('selectionMotion', () => {
  it('slides between aligned rows up to three rows apart', () => {
    expect(selectionMotion(row, { ...row, top: 34 }, 2)).toBe('slide')
    expect(selectionMotion({ ...row, top: 102 }, row, 2)).toBe('slide')
  })

  it('fades between rows farther than three rows', () => {
    expect(selectionMotion(row, { ...row, top: 136 }, 2)).toBe('fade')
  })

  it('fades between rows with a different indent or width', () => {
    expect(selectionMotion(row, { ...row, top: 34, left: 12, width: 228 }, 2)).toBe('fade')
    expect(selectionMotion(row, { ...row, top: 34, width: 200 }, 2)).toBe('fade')
  })
})
