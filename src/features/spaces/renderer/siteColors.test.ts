import { describe, expect, it } from 'vitest'
import { ringColors, ringGradient } from './siteColors'

const SIZE = 8
type Rgba = [number, number, number, number]

function icon(colorAt: (x: number, y: number) => Rgba): Uint8ClampedArray {
  const data = new Uint8ClampedArray(SIZE * SIZE * 4)
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      data.set(colorAt(x, y), (y * SIZE + x) * 4)
    }
  }
  return data
}

describe('ringColors', () => {
  it('places each color of the icon on its side of the ring, clockwise from the top', () => {
    const data = icon((x) => (x < SIZE / 2 ? [255, 0, 0, 255] : [0, 0, 255, 255]))
    const colors = ringColors(data, SIZE, SIZE)
    expect(colors).toHaveLength(17)
    expect(colors?.[4]).toBe('#0000ff')
    expect(colors?.[12]).toBe('#ff0000')
    expect(colors?.[16]).toBe(colors?.[0])
  })

  it('keeps the color of a logo on a white background', () => {
    const data = icon((x, y) => (x > 1 && x < 6 && y > 1 && y < 6 ? [30, 215, 96, 255] : [255, 255, 255, 255]))
    expect(new Set(ringColors(data, SIZE, SIZE))).toEqual(new Set(['#1ed760']))
  })

  it('gives nothing for white, black, transparent or barely colored icons', () => {
    expect(ringColors(icon(() => [255, 255, 255, 255]), SIZE, SIZE)).toBeNull()
    expect(ringColors(icon(() => [0, 0, 0, 255]), SIZE, SIZE)).toBeNull()
    expect(ringColors(icon(() => [255, 0, 0, 0]), SIZE, SIZE)).toBeNull()
    expect(ringColors(icon((x, y) => (x === 0 && y === 0 ? [255, 0, 0, 255] : [0, 0, 0, 255])), SIZE, SIZE)).toBeNull()
  })

  it('mixes every stop with the text color', () => {
    expect(ringGradient(['#ff0000', '#ff0000'])).toBe(
      'conic-gradient(color-mix(in srgb, #ff0000 85%, var(--label)), color-mix(in srgb, #ff0000 85%, var(--label)))'
    )
  })
})
