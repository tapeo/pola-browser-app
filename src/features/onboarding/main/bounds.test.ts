import { describe, expect, it } from 'vitest'
import { welcomeBounds } from './bounds'

const SIZE = { width: 560, height: 600 }
const WORK_AREA = { x: 0, y: 0, width: 2000, height: 1200 }

describe('welcomeBounds', () => {
  it('centers over the tab area', () => {
    const bounds = welcomeBounds({ x: 100, y: 100, width: 1320, height: 860 }, 268, WORK_AREA, SIZE)
    expect(bounds).toEqual({ x: 100 + 268 + Math.round((1320 - 268 - 560) / 2), y: 100 + 130, width: 560, height: 600 })
  })

  it('clamps inside the work area', () => {
    const bounds = welcomeBounds({ x: 1600, y: 900, width: 1320, height: 860 }, 268, WORK_AREA, SIZE)
    expect(bounds.x).toBe(1440)
    expect(bounds.y).toBe(600)
  })
})
