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

  it('slides between aligned columns up to three columns apart', () => {
    expect(selectionMotion(row, { ...row, left: 206 }, 2, 'horizontal')).toBe('slide')
    expect(selectionMotion({ ...row, left: 618 }, row, 2, 'horizontal')).toBe('slide')
  })

  it('fades between columns farther than three columns or with a different width or height', () => {
    expect(selectionMotion(row, { ...row, left: 824 }, 2, 'horizontal')).toBe('fade')
    expect(selectionMotion(row, { ...row, left: 206, top: 2 }, 2, 'horizontal')).toBe('fade')
    expect(selectionMotion(row, { ...row, left: 206, height: 20 }, 2, 'horizontal')).toBe('fade')
  })

  it('fades between rows with a different indent or width', () => {
    expect(selectionMotion(row, { ...row, top: 34, left: 12, width: 228 }, 2)).toBe('fade')
    expect(selectionMotion(row, { ...row, top: 34, width: 200 }, 2)).toBe('fade')
  })
})
