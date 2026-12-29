import { describe, expect, it } from 'vitest'

import { parseThemeObject } from './parse'
import { deriveFromBase, resolveTheme, supportsSlot, swatchesFor } from './resolve'
import { SYSTEM_THEME } from './builtins'

function parseUser(raw: Record<string, unknown>) {
  return parseThemeObject('test', raw, 'user')
}

describe('deriveFromBase', () => {
  it('derives a dark palette from background, foreground and accent', () => {
    const vars = deriveFromBase({ background: '#1e1e1e', foreground: '#ffffff', accent: '#007aff' })
    expect(vars['window-bg']).toBe('#1e1e1e')
    expect(vars['text-bg']).toBe('#121212')
    expect(vars.label).toBe('#ffffff')
    expect(vars['label-2']).toBe('#ffffff8c')
    expect(vars['label-3']).toBe('#ffffff4d')
    expect(vars.separator).toBe('#ffffff1f')
    expect(vars['fill-1']).toBe('#ffffff1a')
    expect(vars['fill-4']).toBe('#ffffff08')
    expect(vars.accent).toBe('#007aff')
    expect(vars.selection).toBe('#007aff')
    expect(vars.link).toBe('#007aff')
    expect(vars['focus-ring']).toBe('#007aff80')
    expect(vars['selection-text']).toBe('#ffffff')
  })

  it('derives a light palette and default foreground', () => {
    const vars = deriveFromBase({ background: '#f2f2f2', accent: '#000000' })
    expect(vars['window-bg']).toBe('#f2f2f2')
    expect(vars['text-bg']).toBe('#f7f7f7')
    expect(vars.label).toBe('#000000e0')
    expect(vars['selection-text']).toBe('#ffffff')
  })

  it('derives only the keys it can from a partial base', () => {
    const vars = deriveFromBase({ accent: '#2fb38a' })
    expect(vars.accent).toBe('#2fb38a')
    expect(vars['window-bg']).toBeUndefined()
    expect(vars.label).toBeUndefined()
  })
})

describe('resolveTheme', () => {
  it('lets explicit colors win over derived colors', () => {
    const theme = parseUser({ version: 1, base: { accent: '#007aff' }, colors: { accent: '#00ff00' } })
    const resolved = resolveTheme(theme, false)
    expect(resolved.vars.accent).toBe('#00ff00')
    expect(resolved.vars.link).toBe('#007aff')
  })

  it('merges variants when appearance follows the system', () => {
    const theme = parseUser({
      version: 1,
      appearance: 'system',
      base: { accent: '#000000' },
      variants: { light: { colors: { accent: '#111111' } }, dark: { colors: { accent: '#ffffff' } } }
    })
    expect(resolveTheme(theme, false).vars.accent).toBe('#111111')
    expect(resolveTheme(theme, true).vars.accent).toBe('#ffffff')
  })

  it('does not force the mode from appearance', () => {
    const theme = parseUser({
      version: 1,
      appearance: 'light',
      base: { accent: '#000000' },
      variants: { light: { colors: { accent: '#222222' } }, dark: { colors: { accent: '#333333' } } }
    })
    expect(resolveTheme(theme, false).vars.accent).toBe('#222222')
    expect(resolveTheme(theme, true).vars.accent).toBe('#333333')
  })

  it('reports which slots a theme supports', () => {
    const adaptive = parseUser({ version: 1, appearance: 'system' })
    expect(supportsSlot(adaptive, 'light')).toBe(true)
    expect(supportsSlot(adaptive, 'dark')).toBe(true)
    const lightOnly = parseUser({ version: 1, appearance: 'light' })
    expect(supportsSlot(lightOnly, 'light')).toBe(true)
    expect(supportsSlot(lightOnly, 'dark')).toBe(false)
    const lightWithDarkVariant = parseUser({
      version: 1,
      appearance: 'light',
      variants: { dark: { colors: { accent: '#000000' } } }
    })
    expect(supportsSlot(lightWithDarkVariant, 'light')).toBe(true)
    expect(supportsSlot(lightWithDarkVariant, 'dark')).toBe(true)
    const darkWithLightVariant = parseUser({
      version: 1,
      appearance: 'dark',
      variants: { light: { colors: { accent: '#ffffff' } } }
    })
    expect(supportsSlot(darkWithLightVariant, 'light')).toBe(true)
    expect(supportsSlot(darkWithLightVariant, 'dark')).toBe(true)
  })

  it('converts metrics to css values', () => {
    const theme = parseUser({
      version: 1,
      metrics: { 'radius-md': 12, 'duration-fast': 120, 'font-sans': 'Inter, sans-serif', 'ease-swift': 'cubic-bezier(0.2, 0.8, 0.2, 1)' }
    })
    const resolved = resolveTheme(theme, false)
    expect(resolved.vars['radius-md']).toBe('12px')
    expect(resolved.vars['duration-fast']).toBe('120ms')
    expect(resolved.vars['font-sans']).toBe('Inter, sans-serif')
    expect(resolved.vars['ease-swift']).toBe('cubic-bezier(0.2, 0.8, 0.2, 1)')
  })

  it('uses window-bg for chrome-bg when vibrancy is disabled', () => {
    const theme = parseUser({ version: 1, vibrancy: false, base: { background: '#102030' } })
    const resolved = resolveTheme(theme, false)
    expect(resolved.vars['chrome-bg']).toBe('#102030')
    expect(resolved.material).toEqual({ vibrancy: false, backgroundColor: '#102030' })
    expect(resolved.issues).toEqual([])
  })

  it('prefers an explicit chrome-bg for the opaque material', () => {
    const theme = parseUser({
      version: 1,
      vibrancy: false,
      base: { background: '#102030' },
      colors: { 'chrome-bg': '#123456' }
    })
    const resolved = resolveTheme(theme, false)
    expect(resolved.material.backgroundColor).toBe('#123456')
    expect(resolved.vars['chrome-bg']).toBe('#123456')
  })

  it('warns and keeps vibrancy without an opaque background', () => {
    const accentOnly = parseUser({ version: 1, vibrancy: false, base: { accent: '#007aff' } })
    const accentResolved = resolveTheme(accentOnly, false)
    expect(accentResolved.material).toEqual({ vibrancy: true, material: 'sidebar', backgroundColor: '#00000000' })
    expect(accentResolved.issues.length).toBe(1)
    const translucent = parseUser({ version: 1, vibrancy: false, colors: { 'chrome-bg': '#10203080' } })
    const translucentResolved = resolveTheme(translucent, false)
    expect(translucentResolved.material.vibrancy).toBe(true)
    expect(translucentResolved.issues.length).toBe(1)
  })

  it('keeps region css and drops theme css when custom css is off', () => {
    const theme = parseUser({
      version: 1,
      css: "[data-region='sidebar'] { color: red; }",
      regions: { sidebar: { colors: { label: '#112233' } } }
    })
    const withCss = resolveTheme(theme, false)
    expect(withCss.css).toContain('color: red')
    expect(withCss.css).toContain("--label: #112233;")
    const withoutCss = resolveTheme(theme, false, { customCss: false })
    expect(withoutCss.css).not.toContain('color: red')
    expect(withoutCss.css).toContain(":root [data-region='sidebar'] {")
    expect(withoutCss.css).toContain("--label: #112233;")
  })

  it('returns the dark System overrides for the System theme', () => {
    const resolved = resolveTheme(SYSTEM_THEME, true)
    expect(resolved.vars).toEqual({ 'button-bg': '#4a4a4a', 'switch-knob-bg': '#ffffff' })
    expect(resolved.css).toBe('')
    expect(resolved.material).toEqual({ vibrancy: true, material: 'sidebar', backgroundColor: '#00000000' })
    expect(resolved.issues).toEqual([])
    expect(resolveTheme(SYSTEM_THEME, false).vars).toEqual({})
  })

  it('derives selection text from a theme that only sets selection', () => {
    const darkSelection = parseUser({ version: 1, colors: { selection: '#0059d1' } })
    expect(resolveTheme(darkSelection, true).vars['selection-text']).toBe('#ffffff')
    const lightSelection = parseUser({ version: 1, colors: { selection: '#d19e00' } })
    expect(resolveTheme(lightSelection, false).vars['selection-text']).toBe('#000000')
    const explicitText = parseUser({ version: 1, colors: { selection: '#0059d1', 'selection-text': '#000000' } })
    expect(resolveTheme(explicitText, true).vars['selection-text']).toBe('#000000')
  })

  it('returns swatches in order and skips missing colors', () => {
    const theme = parseUser({
      version: 1,
      appearance: 'light',
      base: { background: '#ffffff', foreground: '#000000', accent: '#007aff' },
      colors: { 'chrome-bg': '#eeeeee' }
    })
    const swatches = swatchesFor(theme, false)
    expect(swatches).toEqual(['#eeeeee', '#ffffff', '#007aff', '#000000'])
    expect(swatchesFor(theme, true)).toEqual([])
    expect(swatchesFor(SYSTEM_THEME, false)).toEqual(['#ececec', '#ffffff', '#0064e1', 'rgba(0, 0, 0, 0.85)'])
    expect(swatchesFor(SYSTEM_THEME, true)).toEqual(['#323232', '#1e1e1e', '#0a84ff', 'rgba(255, 255, 255, 0.85)'])
  })
})

describe('resolveTheme token kinds', () => {
  it('converts radius, corner shape, keyword, weight and number metrics to CSS values', () => {
    const theme = parseUser({
      version: 1,
      metrics: {
        'essential-size': 44,
        'essential-radius': 'capsule',
        'essential-avatar-radius': '50% / 30%',
        'essential-corner-shape': 'squircle',
        'essential-dropzone-border-style': 'dotted',
        'essential-press-scale': 0.9,
        'font-weight-semibold': 600
      }
    })
    const vars = resolveTheme(theme, false).vars
    expect(vars['essential-size']).toBe('44px')
    expect(vars['essential-radius']).toBe('999px')
    expect(vars['essential-avatar-radius']).toBe('50% / 30%')
    expect(vars['essential-corner-shape']).toBe('squircle')
    expect(vars['essential-dropzone-border-style']).toBe('dotted')
    expect(vars['essential-press-scale']).toBe('0.9')
    expect(vars['font-weight-semibold']).toBe('600')
  })

  it('converts numeric and shorthand radii to px and keeps four-value shapes', () => {
    const numeric = parseUser({ version: 1, metrics: { 'essential-radius': 12, 'essential-avatar-radius': 4 } })
    expect(resolveTheme(numeric, false).vars['essential-radius']).toBe('12px')
    expect(resolveTheme(numeric, false).vars['essential-avatar-radius']).toBe('4px')
    const shorthand = parseUser({
      version: 1,
      metrics: { 'essential-radius': '30% 70% 70% 30% / 30% 30% 70% 70%', 'essential-avatar-radius': 0 }
    })
    expect(resolveTheme(shorthand, false).vars['essential-radius']).toBe('30% 70% 70% 30% / 30% 30% 70% 70%')
    expect(resolveTheme(shorthand, false).vars['essential-avatar-radius']).toBe('0px')
  })

  it('applies variant metrics after top-level metrics', () => {
    const theme = parseUser({
      version: 1,
      metrics: { 'essential-border-width': 1, 'essential-radius': '12px', 'essential-size': 40 },
      variants: { dark: { metrics: { 'essential-border-width': 2, 'essential-radius': '50%' } } }
    })
    const dark = resolveTheme(theme, true).vars
    expect(dark['essential-border-width']).toBe('2px')
    expect(dark['essential-radius']).toBe('50%')
    expect(dark['essential-size']).toBe('40px')
    expect(dark['essential-avatar-radius']).toBeUndefined()
    const light = resolveTheme(theme, false).vars
    expect(light['essential-border-width']).toBe('1px')
    expect(light['essential-radius']).toBe('12px')
    expect(light['essential-avatar-radius']).toBe('9px')
  })

  it('keeps the avatar radius concentric for px radii', () => {
    const defaultInsets = parseUser({ version: 1, metrics: { 'essential-radius': 16 } })
    expect(resolveTheme(defaultInsets, false).vars['essential-avatar-radius']).toBe('12px')
    const customInsets = parseUser({
      version: 1,
      metrics: { 'essential-radius': '20px', 'essential-border-width': 1.5, 'essential-padding': 1 }
    })
    expect(resolveTheme(customInsets, false).vars['essential-avatar-radius']).toBe('17.5px')
    const explicit = parseUser({
      version: 1,
      metrics: { 'essential-radius': 16, 'essential-avatar-radius': 4 }
    })
    expect(resolveTheme(explicit, false).vars['essential-avatar-radius']).toBe('4px')
    const small = parseUser({ version: 1, metrics: { 'essential-radius': 2 } })
    expect(resolveTheme(small, false).vars['essential-avatar-radius']).toBe('0px')
  })

  it('lets the avatar follow the tile when its radius is not a plain px value', () => {
    const percent = parseUser({ version: 1, metrics: { 'essential-radius': '50%' } })
    expect(resolveTheme(percent, false).vars['essential-avatar-radius']).toBeUndefined()
    const capsule = parseUser({ version: 1, metrics: { 'essential-radius': 'capsule' } })
    expect(resolveTheme(capsule, false).vars['essential-avatar-radius']).toBeUndefined()
    const divided = parseUser({ version: 1, metrics: { 'essential-radius': '50% / 30%' } })
    expect(resolveTheme(divided, false).vars['essential-avatar-radius']).toBeUndefined()
  })
})

describe('theme extensions', () => {
  it('scopes region overrides to data-region selectors and merges variants', () => {
    const theme = parseUser({
      version: 1,
      regions: { sidebar: { colors: { label: '#112233' }, metrics: { 'row-height': 32 } } },
      variants: { dark: { regions: { sidebar: { colors: { label: '#445566' } } } } }
    })
    const light = resolveTheme(theme, false)
    expect(light.css).toContain(":root [data-region='sidebar'] {")
    expect(light.css).toContain('--label: #112233;')
    expect(light.css).toContain('--row-height: 32px;')
    expect(light.vars.label).toBeUndefined()
    const dark = resolveTheme(theme, true)
    expect(dark.css).toContain('--label: #445566;')
    expect(dark.css).toContain('--row-height: 32px;')
  })

  it('resolves icon overrides over the defaults and ignores unknown ones', () => {
    const theme = parseUser({ version: 1, icons: { back: 'arrow-left', close: 'not-an-icon' } })
    const resolved = resolveTheme(theme, false)
    expect(resolved.icons.back).toBe('arrow-left')
    expect(resolved.icons.close).toBe('x')
    expect(theme.issues.some((issue) => issue.includes('icons.close'))).toBe(true)
  })

  it('applies compact density defaults before theme metrics', () => {
    const compact = parseUser({ version: 1, layout: { density: 'compact' } })
    const compactResolved = resolveTheme(compact, false)
    expect(compactResolved.vars['row-height']).toBe('24px')
    expect(compactResolved.layout).toEqual({ sidebarPosition: 'left', density: 'compact', sidebarOrder: ['nav-row', 'url-bar', 'essentials', 'tab-list', 'media-bar', 'download-bar', 'sidebar-footer'], hiddenParts: [] })
    const tuned = parseUser({ version: 1, layout: { density: 'compact' }, metrics: { 'row-height': 30 } })
    expect(resolveTheme(tuned, false).vars['row-height']).toBe('30px')
    const comfortable = parseUser({ version: 1 })
    expect(comfortable.layout).toEqual({ sidebarPosition: 'left', density: 'comfortable', sidebarOrder: ['nav-row', 'url-bar', 'essentials', 'tab-list', 'media-bar', 'download-bar', 'sidebar-footer'], hiddenParts: [] })
    expect(resolveTheme(comfortable, false).vars['row-height']).toBeUndefined()
  })

  it('resolves material and layout options', () => {
    const theme = parseUser({ version: 1, material: 'under-window', layout: { 'sidebar-position': 'right' } })
    const resolved = resolveTheme(theme, false)
    expect(resolved.material).toEqual({ vibrancy: true, material: 'under-window', backgroundColor: '#00000000' })
    expect(resolved.layout.sidebarPosition).toBe('right')
    const invalid = parseUser({ version: 1, material: 'glass', layout: { 'sidebar-position': 'top', density: 'dense' } })
    expect(invalid.material).toBe('sidebar')
    expect(invalid.layout).toEqual({ sidebarPosition: 'left', density: 'comfortable', sidebarOrder: ['nav-row', 'url-bar', 'essentials', 'tab-list', 'media-bar', 'download-bar', 'sidebar-footer'], hiddenParts: [] })
    expect(invalid.issues.length).toBeGreaterThanOrEqual(3)
  })

  it('accepts gradients and data images only on background tokens', () => {
    const theme = parseUser({
      version: 1,
      colors: {
        'sidebar-bg': 'linear-gradient(180deg, #101418, #1c2228)',
        'panel-bg': "url('data:image/png;base64,AAAA')",
        'chrome-bg': 'linear-gradient(180deg, #000000, #ffffff)',
        'window-bg': 'linear-gradient(180deg, #101418, #1c2228)',
        separator: 'url(https://example.com/x.png)'
      }
    })
    expect(theme.colors['sidebar-bg']).toBe('linear-gradient(180deg, #101418, #1c2228)')
    expect(theme.colors['panel-bg']).toBe("url('data:image/png;base64,AAAA')")
    expect(theme.colors['chrome-bg']).toBe('linear-gradient(180deg, #000000, #ffffff)')
    expect(theme.colors['window-bg']).toBeUndefined()
    expect(theme.colors.separator).toBeUndefined()
    expect(theme.issues.some((issue) => issue.includes('window-bg does not accept gradients'))).toBe(true)
  })

  it('re-emits derived tokens inside a region when their dependency changes', () => {
    const theme = parseUser({
      version: 1,
      regions: {
        sidebar: {
          colors: { 'label-3': '#111111', 'text-bg': '#222222' },
          metrics: { 'essential-radius': 16 }
        }
      }
    })
    const resolved = resolveTheme(theme, false)
    expect(resolved.css).toContain('--scrollbar-thumb: var(--label-3);')
    expect(resolved.css).toContain('--essential-border: var(--label-3);')
    expect(resolved.css).toContain('--panel-bg: var(--text-bg);')
    expect(resolved.css).toContain('--essential-avatar-radius: var(--essential-radius);')
    expect(resolved.vars['panel-bg']).toBeUndefined()
  })

  it('does not re-emit a token the theme defines explicitly', () => {
    const theme = parseUser({
      version: 1,
      colors: { 'panel-bg': '#101010', 'scrollbar-thumb': '#202020' },
      regions: { sidebar: { colors: { 'text-bg': '#222222', 'label-3': '#111111' } } }
    })
    const resolved = resolveTheme(theme, false)
    expect(resolved.css).not.toContain('--panel-bg:')
    expect(resolved.css).not.toContain('--scrollbar-thumb:')
    expect(resolved.css).toContain('--essential-border: var(--label-3);')
  })
})
