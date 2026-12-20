import { describe, expect, it } from 'vitest'
import { essentialsOverflow } from './essentialsLayout'

describe('essentialsOverflow', () => {
  it('reports no overflow when the strip fits', () => {
    expect(essentialsOverflow(0, 256, 232)).toEqual({ left: false, right: false })
    expect(essentialsOverflow(0, 200, 201)).toEqual({ left: false, right: false })
  })

  it('reports only right overflow at the start', () => {
    expect(essentialsOverflow(0, 188, 232)).toEqual({ left: false, right: true })
  })

  it('reports both sides in the middle', () => {
    expect(essentialsOverflow(20, 188, 232)).toEqual({ left: true, right: true })
  })

  it('reports only left overflow at the end', () => {
    expect(essentialsOverflow(44, 188, 232)).toEqual({ left: true, right: false })
  })

  it('uses a one pixel tolerance on both edges', () => {
    expect(essentialsOverflow(1, 188, 232).left).toBe(false)
    expect(essentialsOverflow(43, 188, 232).right).toBe(false)
    expect(essentialsOverflow(17, 200, 216)).toEqual({ left: true, right: false })
  })
})
