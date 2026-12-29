import { describe, expect, it } from 'vitest'

import { primaryButtonColors, selectionTextColor } from './colors'

describe('system appearance colors', () => {
  it('uses white selection text on the macOS dark accents', () => {
    expect(selectionTextColor('#0059d1', '#000000')).toBe('#ffffff')
    expect(selectionTextColor('#c96003', '#000000')).toBe('#ffffff')
    expect(selectionTextColor('#43932a', '#000000')).toBe('#ffffff')
  })

  it('uses black selection text on the macOS yellow accent', () => {
    expect(selectionTextColor('#d19e00', '#ffffff')).toBe('#000000')
  })

  it('keeps the fallback when the selection color cannot be parsed', () => {
    expect(selectionTextColor('not-a-color', '#ffffff')).toBe('#ffffff')
  })

  it('derives primary buttons from the selection pair', () => {
    expect(primaryButtonColors('#0059d1', '#ffffff')).toEqual({
      'button-primary-bg': '#0059d1',
      'button-primary-bg-hover': '#0050bc',
      'button-primary-text': '#ffffff'
    })
    expect(primaryButtonColors('#d19e00', '#000000')).toEqual({
      'button-primary-bg': '#d19e00',
      'button-primary-bg-hover': '#d6a81a',
      'button-primary-text': '#000000'
    })
  })
})
