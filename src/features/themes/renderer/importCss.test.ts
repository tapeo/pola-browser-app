import { describe, expect, it } from 'vitest'

import { pastedThemeHasCss } from './importCss'

describe('pastedThemeHasCss', () => {
  it('detects a non-blank css string', () => {
    expect(pastedThemeHasCss('{"version":1,"css":"a { color: red; }"}')).toBe(true)
    expect(pastedThemeHasCss('{"version":1,"css":"   "}')).toBe(false)
  })

  it('detects a css array with a non-blank item', () => {
    expect(pastedThemeHasCss('{"version":1,"css":["a {", "  color: red;", "}"]}')).toBe(true)
    expect(pastedThemeHasCss('{"version":1,"css":["", "  "]}')).toBe(false)
    expect(pastedThemeHasCss('{"version":1,"css":[]}')).toBe(false)
  })

  it('returns false for missing css, wrong types and invalid json', () => {
    expect(pastedThemeHasCss('{"version":1}')).toBe(false)
    expect(pastedThemeHasCss('{"version":1,"css":3}')).toBe(false)
    expect(pastedThemeHasCss('{"version":1,"css":["", 3]}')).toBe(false)
    expect(pastedThemeHasCss('{ nope')).toBe(false)
    expect(pastedThemeHasCss('[]')).toBe(false)
  })
})
