import { describe, expect, it } from 'vitest'

import { FEATURED_THEME_IDS, MORE_THEME_IDS, isCatalogBuiltin, isFeaturedBuiltin, isMoreBuiltin } from './themeCatalog'

describe('theme catalog', () => {
  it('keeps featured and more ids disjoint and unique', () => {
    const all = [...FEATURED_THEME_IDS, ...MORE_THEME_IDS]
    expect(new Set(all).size).toBe(all.length)
    expect(FEATURED_THEME_IDS.length).toBeGreaterThan(0)
    expect(MORE_THEME_IDS.length).toBeGreaterThan(0)
  })

  it('classifies featured and more built-ins with an unknown fallback', () => {
    expect(isFeaturedBuiltin('haze')).toBe(true)
    expect(isFeaturedBuiltin('graphite')).toBe(false)
    expect(isMoreBuiltin('graphite')).toBe(true)
    expect(isMoreBuiltin('haze')).toBe(false)
    expect(isCatalogBuiltin('haze')).toBe(true)
    expect(isCatalogBuiltin('graphite')).toBe(true)
    expect(isCatalogBuiltin('classic-blue')).toBe(false)
    expect(isCatalogBuiltin('custom')).toBe(false)
  })
})
