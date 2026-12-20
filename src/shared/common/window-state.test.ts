import { describe, expect, it } from 'vitest'
import { createDefaultWindowState, windowStateSchema } from '@/shared/common/window-state'

describe('window state', () => {
  it('starts without saved bounds', () => {
    expect(createDefaultWindowState()).toEqual({ bounds: null, maximized: false, fullScreen: false })
  })

  it('accepts saved bounds and flags', () => {
    const parsed = windowStateSchema.parse({
      bounds: { x: 40, y: 60, width: 1400, height: 900 },
      maximized: true,
      fullScreen: false
    })
    expect(parsed.bounds).toEqual({ x: 40, y: 60, width: 1400, height: 900 })
    expect(parsed.maximized).toBe(true)
  })

  it('rejects non-positive sizes', () => {
    const result = windowStateSchema.safeParse({
      bounds: { x: 0, y: 0, width: 320, height: 0 },
      maximized: false,
      fullScreen: false
    })
    expect(result.success).toBe(false)
  })
})
