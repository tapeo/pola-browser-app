import { describe, expect, it } from 'vitest'
import { previewCardRect, previewCardRelativeRect } from './bounds'

describe('link preview card bounds', () => {
  it('centers the card leaving side and vertical margins', () => {
    const card = previewCardRect({ x: 100, y: 40, width: 800, height: 600 })
    expect(card).toEqual({ x: 180, y: 70, width: 640, height: 540 })
  })

  it('caps the card width and keeps a minimum vertical margin on short areas', () => {
    const wide = previewCardRect({ x: 0, y: 0, width: 1600, height: 900 })
    expect(wide.width).toBe(1120)
    expect(wide.x).toBe(240)
    expect(wide.y).toBe(45)
    expect(wide.height).toBe(810)
    const narrow = previewCardRect({ x: 10, y: 20, width: 160, height: 300 })
    expect(narrow.x).toBe(50)
    expect(narrow.width).toBe(80)
    expect(narrow.y).toBe(36)
    expect(narrow.height).toBe(268)
    const short = previewCardRect({ x: 0, y: 0, width: 500, height: 120 })
    expect(short.y).toBe(16)
    expect(short.height).toBe(88)
  })

  it('returns a null relative rect for a collapsed tab area', () => {
    expect(previewCardRect({ x: 0, y: 0, width: 0, height: 500 })).toEqual({ x: 0, y: 0, width: 0, height: 0 })
    expect(previewCardRelativeRect({ x: 0, y: 0, width: 0, height: 500 })).toBeNull()
    expect(previewCardRelativeRect({ x: 50, y: 30, width: 800, height: 600 })).toEqual({
      x: 80,
      y: 30,
      width: 640,
      height: 540
    })
  })
})
