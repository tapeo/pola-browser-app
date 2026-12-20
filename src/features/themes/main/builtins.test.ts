import { describe, expect, it } from 'vitest'

import { FEATURED_THEME_IDS, MORE_THEME_IDS } from '@/shared/common/themeCatalog'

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
  it('loads every built-in without issues', () => {
    const themes = getBuiltinThemes()
    const ids = themes.map((theme) => theme.id)
    expect(ids).toEqual([
      'haze',
      'dusk',
      'fjord',
      'gallery',
      'paper',
      'terminal-paper',
      'high-contrast',
      'graphite',
      'plum',
      'dossier',
      'blueprint',
      'risograph'
    ])
    expect(ids).toEqual(BUILTIN_THEME_IDS)
    expect(ids).toEqual([...FEATURED_THEME_IDS, ...MORE_THEME_IDS])
    for (const theme of themes) {
      expect(theme.status).toBe('ok')
      expect(theme.issues).toEqual([])
    }
  })

  it('keeps plum as a built-in in both modes', () => {
    const plum = findBuiltin('plum')
    expect(plum.name).toBe('Plum')
    expect(plum.appearance).toBe('system')
    expect(plum.vibrancy).toBe(false)
    expect(plum.status).toBe('ok')
    expect(plum.issues).toEqual([])
    expect(supportsSlot(plum, 'light')).toBe(true)
    expect(supportsSlot(plum, 'dark')).toBe(true)
    expect(resolveTheme(plum, false).material).toEqual({ vibrancy: false, backgroundColor: '#f9f0ff' })
    expect(resolveTheme(plum, true).material).toEqual({ vibrancy: false, backgroundColor: '#120716' })
    const light = resolveTheme(plum, false)
    expect(light.css).toContain(":root [data-region='sidebar'] {")
    expect(light.css).toContain('--sidebar-bg: #2d1838;')
    expect(light.css).toContain('--panel-bg: var(--text-bg);')
    expect(light.vars['font-sans']).not.toContain('Salesforce')
    const dark = resolveTheme(plum, true)
    expect(dark.css).not.toContain(":root [data-region='sidebar'] {")
  })

  it('keeps graphite opaque in both modes', () => {
    const graphite = findBuiltin('graphite')
    expect(graphite.appearance).toBe('system')
    expect(graphite.vibrancy).toBe(false)
    expect(supportsSlot(graphite, 'light')).toBe(true)
    expect(supportsSlot(graphite, 'dark')).toBe(true)
    expect(resolveTheme(graphite, false).material.vibrancy).toBe(false)
    expect(resolveTheme(graphite, true).material.vibrancy).toBe(false)
    expect(resolveTheme(graphite, false).material.backgroundColor).not.toBe(resolveTheme(graphite, true).material.backgroundColor)
    expect(resolveTheme(graphite, false).vars['label-2']).toBe('#1c1c1ea6')
    expect(resolveTheme(graphite, true).vars['label-2']).toBe('#f2f2f28c')
    const light = resolveTheme(graphite, false)
    expect(light.vars['label-3']).toBe('#1c1c1e80')
    expect(light.vars.placeholder).toBe('#1c1c1e80')
    expect(light.vars['focus-ring']).toBe('#5b6470cc')
    expect(light.vars['profile-red']).toBe('#b3423a')
    expect(light.vars['profile-yellow']).toBe('#8a6d12')
    expect(light.vars['profile-pink']).toBe('#a84a6c')
    const dark = resolveTheme(graphite, true)
    expect(dark.vars['label-3']).toBe('#f2f2f266')
    expect(dark.vars.placeholder).toBe('#f2f2f266')
    expect(dark.vars['focus-ring']).toBe('#98989dcc')
    expect(dark.vars['profile-red']).toBe('#ff6961')
    expect(dark.vars['profile-green']).toBe('#4cd964')
    expect(dark.vars['profile-pink']).toBe('#ff6482')
  })

  it('keeps dusk as a dark theme', () => {
    const dusk = findBuiltin('dusk')
    expect(dusk.appearance).toBe('dark')
    expect(supportsSlot(dusk, 'dark')).toBe(true)
    expect(supportsSlot(dusk, 'light')).toBe(false)
    const dark = resolveTheme(dusk, true)
    expect(dark.vars['selection-text']).toBeDefined()
    expect(dark.vars['label-3']).toBe('#f4e9df66')
    expect(dark.vars.placeholder).toBe('#f4e9df66')
    expect(dark.vars['focus-ring']).toBe('#ff7a33b3')
    expect(dark.material).toEqual({ vibrancy: true, material: 'hud', backgroundColor: '#00000000' })
    expect(dark.vars['panel-bg']).toBe('#1f1814c7')
    expect(dark.vars['panel-blur']).toBe('24px')
  })

  it('keeps gallery opaque in both modes', () => {
    const theme = findBuiltin('gallery')
    expect(theme.name).toBe('Gallery')
    expect(theme.appearance).toBe('system')
    expect(theme.vibrancy).toBe(false)
    expect(supportsSlot(theme, 'light')).toBe(true)
    expect(supportsSlot(theme, 'dark')).toBe(true)
    const light = resolveTheme(theme, false)
    expect(light.material).toEqual({ vibrancy: false, backgroundColor: '#fafafa' })
    expect(light.issues).toEqual([])
    const dark = resolveTheme(theme, true)
    expect(dark.material).toEqual({ vibrancy: false, backgroundColor: '#000000' })
    expect(dark.issues).toEqual([])
  })

  it('resolves gallery light colors and metrics', () => {
    const theme = findBuiltin('gallery')
    const light = resolveTheme(theme, false)
    expect(light.vars.label).toBe('#262626')
    expect(light.vars.accent).toBe('#3b5bdb')
    expect(light.vars.link).toBe('#2b44b0')
    expect(light.vars.selection).toBe('#3b5bdb')
    expect(light.vars['selection-text']).toBe('#ffffff')
    expect(light.vars['text-bg']).toBe('#ffffff')
    expect(light.vars.separator).toBe('#dbdbdb')
    expect(light.vars['profile-pink']).toBe('#d6336c')
    expect(light.vars['profile-red']).toBe('#e03131')
    expect(light.vars['profile-orange']).toBe('#e86a0c')
    expect(light.vars['profile-yellow']).toBe('#a87a00')
    expect(light.vars['icon-stroke-width']).toBe('2')
    expect(light.vars['profile-green']).toBe('#2f9e44')
    expect(light.vars['profile-teal']).toBe('#0f8f9a')
    expect(light.vars['profile-blue']).toBe('#3b5bdb')
    expect(light.vars['profile-purple']).toBe('#7048e8')
    expect(light.vars['radius-md']).toBe('10px')
    expect(light.vars['duration-medium']).toBe('220ms')
  })

  it('resolves gallery dark colors without light leaks', () => {
    const theme = findBuiltin('gallery')
    const dark = resolveTheme(theme, true)
    expect(dark.vars['chrome-bg']).toBe('#000000')
    expect(dark.vars.label).toBe('#f5f5f5')
    expect(dark.vars['text-bg']).toBe('#121212')
    expect(dark.vars.separator).toBe('#363636')
    expect(dark.vars.link).toBe('#91a7ff')
    expect(dark.vars.accent).toBe('#5c7cfa')
    expect(dark.vars.selection).toBe('#4263eb')
    expect(dark.vars['profile-pink']).toBe('#f06595')
    expect(dark.vars['profile-red']).toBe('#ff6b6b')
    expect(dark.vars['profile-orange']).toBe('#e8590c')
    expect(dark.vars['profile-yellow']).toBe('#fcc419')
    expect(dark.vars['profile-green']).toBe('#58c322')
    expect(dark.vars['profile-teal']).toBe('#2ec4c4')
    expect(dark.vars['profile-blue']).toBe('#91a7ff')
    expect(dark.vars['profile-purple']).toBe('#9775fa')
    expect(dark.vars['chrome-bg']).not.toBe('#fafafa')
  })

  it('keeps the gallery css independent of the theme id', () => {
    const theme = findBuiltin('gallery')
    expect(theme.css).toContain('[data-region="sidebar"]')
    expect(theme.css).toContain('[data-region="settings-nav"]')
    expect(theme.css).toContain('linear-gradient')
    expect(theme.css).toContain('#845ef7')
    expect(theme.css).not.toContain('data-theme-id')
    expect(theme.css).not.toContain('!important')
  })

  it('keeps high contrast readable in both modes', () => {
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
    expect(theme.css).toBe('')
  })

  it('keeps paper warm and serif in both modes', () => {
    const theme = findBuiltin('paper')
    expect(theme.appearance).toBe('light')
    expect(supportsSlot(theme, 'light')).toBe(true)
    expect(supportsSlot(theme, 'dark')).toBe(false)
    const light = resolveTheme(theme, false)
    expect(light.material).toEqual({ vibrancy: false, backgroundColor: '#ede6d8' })
    expect(light.issues).toEqual([])
    expect(light.vars['font-sans']).toBe("Charter, 'Iowan Old Style', Georgia, serif")
    expect(light.vars.accent).toBe('#a33a24')
    expect(light.vars.link).toBe('#8f3220')
    expect(light.vars['radius-md']).toBe('4px')
    expect(light.vars['icon-stroke-width']).toBe('1.5')
    expect(theme.css).toBe('')
  })

  it('keeps fjord cool in both modes', () => {
    const theme = findBuiltin('fjord')
    expect(theme.appearance).toBe('system')
    expect(supportsSlot(theme, 'light')).toBe(true)
    expect(supportsSlot(theme, 'dark')).toBe(true)
    const light = resolveTheme(theme, false)
    expect(light.material).toEqual({ vibrancy: false, backgroundColor: '#e5e9f0' })
    expect(light.issues).toEqual([])
    expect(light.vars.accent).toBe('#4c6a92')
    const dark = resolveTheme(theme, true)
    expect(dark.material).toEqual({ vibrancy: false, backgroundColor: '#272c36' })
    expect(dark.issues).toEqual([])
    expect(dark.vars.label).toBe('#eceff4')
    expect(dark.vars.accent).toBe('#88c0d0')
    expect(dark.vars['selection-text']).toBe('#2e3440')
    expect(Object.keys(theme.metrics).length).toBe(0)
    expect(theme.css).toBe('')
  })

  it('keeps dossier square and khaki in both modes', () => {
    const theme = findBuiltin('dossier')
    expect(theme.name).toBe('Dossier')
    expect(theme.appearance).toBe('system')
    expect(theme.vibrancy).toBe(false)
    expect(supportsSlot(theme, 'light')).toBe(true)
    expect(supportsSlot(theme, 'dark')).toBe(true)
    const light = resolveTheme(theme, false)
    expect(light.material).toEqual({ vibrancy: false, backgroundColor: '#ccc8b1' })
    expect(light.issues).toEqual([])
    expect(light.vars['font-sans']).toBe('"Helvetica Neue", Helvetica, Arial, sans-serif')
    expect(light.vars['radius-md']).toBe('0px')
    expect(light.vars['window-bg']).toBe('#ccc8b1')
    expect(light.vars.label).toBe('#211f1b')
    expect(light.vars['selection-text']).toBe('#dcd8c2')
    expect(light.vars['panel-shadow']).toBe('6px 6px 0 #b1ad96')
    expect(light.vars['icon-stroke-width']).toBe('1.5')
    const dark = resolveTheme(theme, true)
    expect(dark.material).toEqual({ vibrancy: false, backgroundColor: '#2f2d26' })
    expect(dark.issues).toEqual([])
    expect(dark.vars.label).toBe('#d1cdb7')
    expect(dark.vars['window-bg']).toBe('#2f2d26')
    expect(dark.vars['sidebar-bg']).toBe('#282620')
    expect(dark.vars['panel-bg']).toBe('#3b3930')
    expect(dark.vars['selection-text']).toBe('#2f2d26')
    expect(theme.css).toContain("[data-region='content']")
    expect(theme.css).toContain('data:image/svg+xml')
    expect(theme.css).toContain("[data-part='tab-row']")
    expect(theme.css).toContain('--dossier-grid')
    expect(theme.css).not.toContain('circle')
    expect(theme.css).not.toContain('data-theme-id')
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

  it('keeps blueprint blue in both modes', () => {
    const theme = findBuiltin('blueprint')
    expect(theme.name).toBe('Blueprint')
    expect(theme.appearance).toBe('system')
    expect(theme.vibrancy).toBe(false)
    expect(supportsSlot(theme, 'light')).toBe(true)
    expect(supportsSlot(theme, 'dark')).toBe(true)
    const light = resolveTheme(theme, false)
    expect(light.material).toEqual({ vibrancy: false, backgroundColor: '#e6edf6' })
    expect(light.issues).toEqual([])
    expect(light.vars['label-3']).toBe('#557296')
    expect(light.vars['selection-text']).toBe('#ffffff')
    const dark = resolveTheme(theme, true)
    expect(dark.material).toEqual({ vibrancy: false, backgroundColor: '#0f2f58' })
    expect(dark.issues).toEqual([])
    expect(dark.vars['label-3']).toBe('#9dbbe0')
    expect(dark.vars['selection-text']).toBe('#0b2340')
    expect(theme.css).toContain('--bp-major')
    expect(theme.css).not.toContain('url(')
  })

  it('keeps risograph on the light slot with grain', () => {
    const theme = findBuiltin('risograph')
    expect(theme.name).toBe('Risograph')
    expect(theme.appearance).toBe('light')
    expect(theme.vibrancy).toBe(false)
    expect(supportsSlot(theme, 'light')).toBe(true)
    expect(supportsSlot(theme, 'dark')).toBe(false)
    const light = resolveTheme(theme, false)
    expect(light.material).toEqual({ vibrancy: false, backgroundColor: '#ede4d2' })
    expect(light.issues).toEqual([])
    expect(light.vars['label-3']).toBe('#6c6e86')
    expect(theme.css).toContain('feTurbulence')
  })

  it('keeps haze soft and grained in both modes', () => {
    const theme = findBuiltin('haze')
    expect(theme.name).toBe('Haze')
    expect(theme.appearance).toBe('system')
    expect(theme.vibrancy).toBe(false)
    expect(supportsSlot(theme, 'light')).toBe(true)
    expect(supportsSlot(theme, 'dark')).toBe(true)
    const light = resolveTheme(theme, false)
    expect(light.material).toEqual({ vibrancy: false, backgroundColor: '#d3d2df' })
    expect(light.issues).toEqual([])
    expect(light.vars['chrome-bg']).toBe('#d3d2df')
    expect(light.vars['sidebar-bg']).toContain('linear-gradient')
    expect(light.vars.accent).toBe('#2b63d8')
    expect(light.vars['panel-bg']).toBe('#fdfcffeb')
    expect(light.vars['panel-blur']).toBe('20px')
    const dark = resolveTheme(theme, true)
    expect(dark.material).toEqual({ vibrancy: false, backgroundColor: '#1e1e26' })
    expect(dark.issues).toEqual([])
    expect(dark.vars.label).toBe('#f2f1f7')
    expect(dark.vars['chrome-bg']).toBe('#1e1e26')
    expect(dark.vars['sidebar-bg']).toContain('linear-gradient')
    expect(dark.vars.accent).toBe('#6b93f0')
    expect(dark.vars['selection-text']).toBe('#101018')
    expect(theme.css).toContain('feTurbulence')
    expect(theme.css).toContain("[data-region='sidebar']")
    expect(theme.css).toContain('var(--haze-grain)')
    expect(theme.css).toContain("[data-part='tab-row'][data-active='true']")
    expect(theme.css).not.toContain('data-theme-id')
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
