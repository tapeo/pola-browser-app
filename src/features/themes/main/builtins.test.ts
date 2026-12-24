import { describe, expect, it } from 'vitest'

import { buildTemplate, getBuiltinThemes, serializeTheme } from './builtins'
import { parseThemeObject } from './parse'
import type { ParsedTheme } from './parse'
import { resolveTheme, supportsSlot } from './resolve'
import { BUILTIN_THEME_IDS } from './tokens'

function findBuiltin(id: string): ParsedTheme {
  const theme = getBuiltinThemes().find((item) => item.id === id)
  if (!theme) {
    throw new Error(`missing built-in ${id}`)
  }
  return theme
}

describe('built-in themes', () => {
  it('loads every built-in without issues and in both slots', () => {
    const themes = getBuiltinThemes()
    const ids = themes.map((theme) => theme.id)
    expect(ids).toEqual(['glass', 'haze', 'terminal-paper', 'high-contrast', 'dusk', 'dune'])
    expect(ids).toEqual(BUILTIN_THEME_IDS)
    for (const theme of themes) {
      expect(theme.status).toBe('ok')
      expect(theme.issues).toEqual([])
      expect(supportsSlot(theme, 'light')).toBe(true)
      expect(supportsSlot(theme, 'dark')).toBe(true)
    }
  })

  it('keeps high contrast readable in both modes with an accent active row', () => {
    const theme = findBuiltin('high-contrast')
    expect(theme.appearance).toBe('system')
    expect(theme.vibrancy).toBe(false)
    expect(supportsSlot(theme, 'light')).toBe(true)
    expect(supportsSlot(theme, 'dark')).toBe(true)
    const light = resolveTheme(theme, false)
    expect(light.material).toEqual({ vibrancy: false, backgroundColor: '#f2f2f2' })
    expect(light.issues).toEqual([])
    expect(light.vars.label).toBe('#000000')
    expect(light.vars['selection-text']).toBe('#ffffff')
    expect(light.vars['focus-ring']).toBe('#0040b0')
    expect(light.vars['text-body']).toBe('14px')
    const dark = resolveTheme(theme, true)
    expect(dark.material).toEqual({ vibrancy: false, backgroundColor: '#000000' })
    expect(dark.issues).toEqual([])
    expect(dark.vars.label).toBe('#ffffff')
    expect(dark.vars['selection-text']).toBe('#000000')
    expect(dark.vars['profile-red']).toBe('#ff7b72')
    expect(theme.metrics['tab-unloaded-opacity']).toBe(0.65)
    expect(light.vars['icon-stroke-width']).toBe('2.25')
    expect(light.vars['border-hairline']).toBe('1px')
    expect(light.vars['focus-ring-width']).toBe('4px')
    expect(light.vars['ring-width']).toBe('2px')
    expect(light.vars['selection-ring-width']).toBe('3px')
    expect(light.vars['scrollbar-thickness']).toBe('10px')
    expect(theme.css).toContain("[data-part='tab-row'][data-active='true']")
    expect(theme.css).toContain('var(--accent)')
  })

  it('keeps terminal paper monospaced and square in both modes', () => {
    const theme = findBuiltin('terminal-paper')
    expect(theme.name).toBe('Terminal Paper')
    expect(theme.appearance).toBe('system')
    expect(theme.vibrancy).toBe(false)
    expect(supportsSlot(theme, 'light')).toBe(true)
    expect(supportsSlot(theme, 'dark')).toBe(true)
    const light = resolveTheme(theme, false)
    expect(light.material).toEqual({ vibrancy: false, backgroundColor: '#ece4d3' })
    expect(light.issues).toEqual([])
    expect(light.vars['font-sans']).toBe("ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace")
    expect(light.vars.accent).toBe('#3a6b4c')
    expect(light.vars['window-bg']).toBe('#faf6ed')
    expect(light.vars['radius-md']).toBe('0px')
    expect(light.vars['icon-stroke-width']).toBe('1.5')
    expect(light.icons.back).toBe('arrow-left')
    expect(light.icons.forward).toBe('arrow-right')
    expect(light.icons.close).toBe('x')
    expect(light.vars['essential-radius']).toBe('0px')
    expect(light.vars['content-shadow']).toBe('none')
    const dark = resolveTheme(theme, true)
    expect(dark.material).toEqual({ vibrancy: false, backgroundColor: '#181614' })
    expect(dark.issues).toEqual([])
    expect(dark.vars.label).toBe('#e8e0cf')
    expect(dark.vars.accent).toBe('#8fb996')
    expect(dark.vars['window-bg']).toBe('#1f1d1a')
    expect(dark.vars['selection-text']).toBe('#1c1a17')
    expect(theme.css).toBe('')
  })

  it('keeps haze soft and grained in both modes', () => {
    const theme = findBuiltin('haze')
    expect(theme.name).toBe('Haze')
    expect(theme.appearance).toBe('system')
    expect(theme.vibrancy).toBe(false)
    expect(supportsSlot(theme, 'light')).toBe(true)
    expect(supportsSlot(theme, 'dark')).toBe(true)
    const light = resolveTheme(theme, false)
    expect(light.material).toEqual({ vibrancy: false, backgroundColor: '#d0d1e0' })
    expect(light.issues).toEqual([])
    expect(light.vars['chrome-bg']).toBe('#d0d1e0')
    expect(light.vars['sidebar-bg']).toContain('linear-gradient')
    expect(light.vars['sidebar-bg']).toContain('#d0d1e0')
    expect(light.vars.accent).toBe('#2b63d8')
    expect(light.vars['panel-bg']).toBe('#fdfcffeb')
    expect(light.vars['panel-blur']).toBe('20px')
    const dark = resolveTheme(theme, true)
    expect(dark.material).toEqual({ vibrancy: false, backgroundColor: '#292938' })
    expect(dark.issues).toEqual([])
    expect(dark.vars.label).toBe('#f2f1f7')
    expect(dark.vars['chrome-bg']).toBe('#292938')
    expect(dark.vars['sidebar-bg']).toContain('linear-gradient')
    expect(dark.vars['sidebar-bg']).toContain('#292938')
    expect(dark.vars.accent).toBe('#6b93f0')
    expect(dark.vars['selection-text']).toBe('#101018')
    expect(dark.vars['tab-unloaded-opacity']).toBe('0.72')
    expect(theme.css).toContain('feTurbulence')
    expect(theme.css).toContain("[data-region='sidebar']")
    expect(theme.css).toContain('var(--haze-grain)')
    expect(theme.css).toContain("[data-part='tab-row'][data-active='true']")
    expect(theme.css).not.toContain('data-theme-id')
  })

  it('keeps dusk warm and clay-colored in both modes', () => {
    const theme = findBuiltin('dusk')
    expect(theme.name).toBe('Dusk')
    expect(theme.appearance).toBe('system')
    expect(theme.vibrancy).toBe(false)
    expect(supportsSlot(theme, 'light')).toBe(true)
    expect(supportsSlot(theme, 'dark')).toBe(true)
    const light = resolveTheme(theme, false)
    expect(light.material).toEqual({ vibrancy: false, backgroundColor: '#e9cdc2' })
    expect(light.issues).toEqual([])
    expect(light.vars['window-bg']).toBe('#fffaf7')
    expect(light.vars['chrome-bg']).toBe('#e9cdc2')
    expect(light.vars.label).toBe('#2e1a17')
    expect(light.vars.accent).toBe('#b0441f')
    expect(light.vars['selection-text']).toBe('#ffffff')
    expect(light.vars['radius-md']).toBe('10px')
    expect(light.vars['font-sans']).toContain('system-ui')
    expect(light.vars['icon-stroke-width']).toBe('1.75')
    const dark = resolveTheme(theme, true)
    expect(dark.material).toEqual({ vibrancy: false, backgroundColor: '#3a2024' })
    expect(dark.issues).toEqual([])
    expect(dark.vars['window-bg']).toBe('#1e1315')
    expect(dark.vars.label).toBe('#f8e9e4')
    expect(dark.vars.accent).toBe('#ff8f66')
    expect(dark.vars['selection-text']).toBe('#1e1315')
    expect(theme.css).toBe('')
  })

  it('keeps built-in theme css on stable hooks', () => {
    for (const theme of getBuiltinThemes()) {
      expect(theme.css, theme.id).not.toContain('data-testid')
      let selectors = theme.css.replace(/\/\*[\s\S]*?\*\//g, '')
      selectors = selectors.replace(/"(?:[^"\\]|\\.)*"/g, '""')
      selectors = selectors.replace(/'(?:[^'\\]|\\.)*'/g, "''")
      selectors = selectors.replace(/url\([^)]*\)/gi, 'url()')
      expect(selectors, theme.id).not.toMatch(/(^|[\s,>+~(])\.[a-zA-Z_-]/)
    }
  })
})

describe('theme template', () => {
  it('round-trips through serialize and parse without issues', () => {
    const template = buildTemplate('My theme')
    const serialized = serializeTheme(template)
    expect(serialized.startsWith('{\n  "$schema": "./theme.schema.json"')).toBe(true)
    const parsed = parseThemeObject('my-theme', JSON.parse(serialized) as unknown, 'user')
    expect(parsed.status).toBe('ok')
    expect(parsed.issues).toEqual([])
    expect(parsed).toEqual(template)
  })

  it('serializes a theme file with its settings', () => {
    const copy = {
      ...buildTemplate('Copied'),
      vibrancy: false,
      css: "[data-region='sidebar'] {\n  color: red;\n}\n"
    }
    const serialized = serializeTheme(copy)
    expect(serialized).toContain('"vibrancy": false')
    expect(serialized).toContain('"radius-md": 10')
    const parsed = JSON.parse(serialized) as { css: string[] }
    expect(parsed.css).toEqual(["[data-region='sidebar'] {", '  color: red;', '}'])
  })

  it('serializes built-in css as an array of lines and round-trips it', () => {
    for (const theme of getBuiltinThemes()) {
      if (theme.css.trim() === '') {
        continue
      }
      const serialized = serializeTheme(theme)
      const parsed = JSON.parse(serialized) as { css?: unknown }
      expect(Array.isArray(parsed.css), `${theme.id} css should be an array`).toBe(true)
      const reparsed = parseThemeObject(`${theme.id}-copy`, parsed, 'user')
      expect(reparsed.status, `${theme.id} issues: ${reparsed.issues.join('; ')}`).toBe('ok')
      expect(reparsed.css).toBe(theme.css)
    }
  })

  it('does not write a css key for the starter template', () => {
    const serialized = serializeTheme(buildTemplate('My theme'))
    const parsed = JSON.parse(serialized) as Record<string, unknown>
    expect('css' in parsed).toBe(false)
  })
})
