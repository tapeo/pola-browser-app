import { describe, expect, it } from 'vitest'

import { parseThemeObject } from './parse'
import { regionVarsForTheme, resolveTheme } from './resolve'

function parseUser(raw: Record<string, unknown>) {
  return parseThemeObject('test', raw, 'user')
}

describe('loading-bar token', () => {
  it('uses the accent when the theme only sets an accent', () => {
    const resolved = resolveTheme(parseUser({ version: 1, base: { background: '#ffffff', accent: '#003c8f' } }), false)
    expect(resolved.vars['loading-bar']).toBe('var(--accent)')
  })

  it('uses the accent default when the theme has no accent', () => {
    const resolved = resolveTheme(parseUser({ version: 1, base: { background: '#ffffff' } }), false)
    expect(resolved.vars['loading-bar']).toBe('var(--accent)')
  })

  it('keeps an explicit loading-bar color as written', () => {
    const resolved = resolveTheme(
      parseUser({
        version: 1,
        base: { background: '#ffffff', accent: '#ffffff' },
        colors: { 'loading-bar': '#123456' }
      }),
      false
    )
    expect(resolved.vars['loading-bar']).toBe('#123456')
  })

  it('falls back to label when the accent matches the background', () => {
    const resolved = resolveTheme(parseUser({ version: 1, base: { background: '#ffffff', accent: '#ffffff' } }), false)
    expect(resolved.vars['loading-bar']).toBe(resolved.vars.label)
  })

  it('checks the contrast in the content region', () => {
    const theme = parseUser({
      version: 1,
      base: { background: '#ffffff', accent: '#003c8f' },
      regions: { content: { colors: { accent: '#ffffff' } } }
    })
    const regionVars = regionVarsForTheme(theme, false)
    expect(regionVars.content['loading-bar']).toBe(regionVars.content.label ?? resolveTheme(theme, false).vars.label)
  })

  it('resolves the dark variant separately', () => {
    const theme = parseUser({
      version: 1,
      appearance: 'system',
      variants: {
        light: { base: { background: '#ffffff', accent: '#000000' } },
        dark: { base: { background: '#101010', accent: '#101010' } }
      }
    })
    expect(resolveTheme(theme, false).vars['loading-bar']).toBe('var(--accent)')
    expect(resolveTheme(theme, true).vars['loading-bar']).toBe(resolveTheme(theme, true).vars.label)
  })
})
