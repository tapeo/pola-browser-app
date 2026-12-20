import { describe, expect, it } from 'vitest'

import { isPopupFeatures } from './popupFeatures'

describe('isPopupFeatures', () => {
  it('treats empty and noopener-only features as tabs', () => {
    expect(isPopupFeatures('')).toBe(false)
    expect(isPopupFeatures('noopener')).toBe(false)
    expect(isPopupFeatures('noopener,noreferrer')).toBe(false)
    expect(isPopupFeatures(' NoReferrer ')).toBe(false)
    expect(isPopupFeatures('noopener, noreferrer, attributionsrc')).toBe(false)
  })

  it('treats sizing features as popups', () => {
    expect(isPopupFeatures('width=420,height=320')).toBe(true)
    expect(isPopupFeatures('noopener,width=400')).toBe(true)
  })

  it('honours the popup flag value', () => {
    expect(isPopupFeatures('popup')).toBe(true)
    expect(isPopupFeatures('popup=1')).toBe(true)
    expect(isPopupFeatures('popup=0')).toBe(false)
    expect(isPopupFeatures('popup=0,noopener')).toBe(false)
  })
})
