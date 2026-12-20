import { describe, expect, it } from 'vitest'

import {
  contrastText,
  formatColor,
  isSafeCssValue,
  luminance,
  mix,
  parseColor,
  toOpaqueHex,
  withAlpha
} from './color'

describe('parseColor and formatColor', () => {
  it('parses hex colors in all supported lengths', () => {
    expect(formatColor(parseColor('#abc') ?? { r: 0, g: 0, b: 0, a: 1 })).toBe('#aabbcc')
    expect(formatColor(parseColor('#abcd') ?? { r: 0, g: 0, b: 0, a: 1 })).toBe('#aabbccdd')
    expect(formatColor(parseColor('#aabbcc') ?? { r: 0, g: 0, b: 0, a: 1 })).toBe('#aabbcc')
    expect(formatColor(parseColor('#aabbcc80') ?? { r: 0, g: 0, b: 0, a: 1 })).toBe('#aabbcc80')
  })

  it('parses rgb functions with comma and space syntax', () => {
    expect(formatColor(parseColor('rgb(255, 0, 0)') ?? { r: 0, g: 0, b: 0, a: 1 })).toBe('#ff0000')
    expect(formatColor(parseColor('rgba(255, 0, 0, 0.5)') ?? { r: 0, g: 0, b: 0, a: 1 })).toBe('#ff000080')
    expect(formatColor(parseColor('rgb(255 0 0 / 50%)') ?? { r: 0, g: 0, b: 0, a: 1 })).toBe('#ff000080')
    expect(formatColor(parseColor('rgba(10, 20, 30, 1)') ?? { r: 0, g: 0, b: 0, a: 1 })).toBe('#0a141e')
  })

  it('parses transparent', () => {
    const color = parseColor('transparent')
    expect(color).not.toBeNull()
    expect(formatColor(color ?? { r: 0, g: 0, b: 0, a: 1 })).toBe('#00000000')
  })

  it('rejects invalid input', () => {
    expect(parseColor('')).toBeNull()
    expect(parseColor('#12')).toBeNull()
    expect(parseColor('#gggggg')).toBeNull()
    expect(parseColor('rgb(300, 0, 0)')).toBeNull()
    expect(parseColor('rgba(0, 0, 0, 2)')).toBeNull()
    expect(parseColor('rgb(0, 0, / 0.5)')).toBeNull()
    expect(parseColor('not-a-color')).toBeNull()
  })
})

describe('color operations', () => {
  it('applies alpha factors', () => {
    const color = parseColor('#ffffff') ?? { r: 0, g: 0, b: 0, a: 1 }
    expect(formatColor(withAlpha(color, 0.5))).toBe('#ffffff80')
  })

  it('mixes colors', () => {
    const first = { r: 0, g: 0, b: 0, a: 1 }
    const second = { r: 255, g: 255, b: 255, a: 1 }
    expect(formatColor(mix(first, second, 0.5))).toBe('#808080')
  })

  it('computes luminance and contrast text', () => {
    const white = { r: 255, g: 255, b: 255, a: 1 }
    const black = { r: 0, g: 0, b: 0, a: 1 }
    expect(luminance(white)).toBeCloseTo(1)
    expect(luminance(black)).toBe(0)
    expect(contrastText(black)).toBe('#ffffff')
    expect(contrastText(white)).toBe('#000000')
  })

  it('returns an opaque hex only for opaque colors', () => {
    const opaque = parseColor('#102030')
    const translucent = parseColor('#10203080')
    if (opaque && translucent) {
      expect(toOpaqueHex(opaque)).toBe('#102030')
      expect(toOpaqueHex(translucent)).toBeNull()
    }
  })

  it('checks safe css values', () => {
    expect(isSafeCssValue('0 1px 2px rgba(0, 0, 0, 0.12)')).toBe(true)
    expect(isSafeCssValue("Inter, 'SF Pro Text', sans-serif")).toBe(true)
    expect(isSafeCssValue('url(https://example.com/x.png)')).toBe(false)
    expect(isSafeCssValue('bad; value')).toBe(false)
    expect(isSafeCssValue('bad{value}')).toBe(false)
    expect(isSafeCssValue('bad\\value')).toBe(false)
  })
})
