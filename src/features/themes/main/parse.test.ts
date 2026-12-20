import { describe, expect, it } from 'vitest'

import { parseThemeFile, parseThemeObject } from './parse'
import { MAX_CSS_CHARS } from './tokens'

describe('parseThemeFile', () => {
  it('parses a minimal valid file', () => {
    const theme = parseThemeFile('my-theme.json', '{"version":1}')
    expect(theme.id).toBe('my-theme')
    expect(theme.name).toBe('my-theme')
    expect(theme.appearance).toBe('system')
    expect(theme.vibrancy).toBe(true)
    expect(theme.status).toBe('ok')
    expect(theme.issues).toEqual([])
  })

  it('returns fatal errors', () => {
    expect(parseThemeFile('my-theme.json', '{ bad').status).toBe('error')
    expect(parseThemeFile('my-theme.json', '[]').status).toBe('error')
    expect(parseThemeFile('my-theme.json', '{"version":2}').status).toBe('error')
    expect(parseThemeFile('my-theme.json', '{}').status).toBe('error')
    expect(parseThemeFile('my-theme.json', '{"version":1,"name":3}').status).toBe('error')
    expect(parseThemeFile('system.json', '{"version":1}').status).toBe('error')
    expect(parseThemeFile('graphite.json', '{"version":1}').status).toBe('error')
    expect(parseThemeFile('My Theme.json', '{"version":1}').status).toBe('error')
  })

  it('collects warnings for unknown keys, invalid colors and invalid metrics', () => {
    const raw = {
      version: 1,
      unknownTop: true,
      appearance: 'neon',
      vibrancy: 'yes',
      base: { background: 'nope', accent: '#007aff', extra: '#fff' },
      colors: { 'unknown-token': '#fff', accent: 'rgb(0, 255, 0)', separator: 'bad', 'content-shadow': '0 1px 2px black' },
      metrics: { 'radius-md': 12, 'row-height': 99, 'unknown-metric': 2, 'font-sans': 'Inter, sans-serif', 'ease-swift': 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
      variants: { light: { colors: { accent: '#123456' } }, extra: {} },
      css: '@import "x.css";'
    }
    const theme = parseThemeFile('warn.json', JSON.stringify(raw))
    expect(theme.status).toBe('warning')
    expect(theme.appearance).toBe('system')
    expect(theme.vibrancy).toBe(true)
    expect(theme.base.accent).toBe('#007aff')
    expect(theme.colors.accent).toBe('#00ff00')
    expect(theme.colors['content-shadow']).toBe('0 1px 2px black')
    expect(theme.metrics['radius-md']).toBe(12)
    expect(theme.metrics['row-height']).toBeUndefined()
    expect(theme.metrics['font-sans']).toBe('Inter, sans-serif')
    expect(theme.css).toBe('')
    expect(theme.issues.length).toBeGreaterThan(5)
    expect(theme.issues.some((issue) => issue.includes('unknown key'))).toBe(true)
    expect(theme.issues.some((issue) => issue.includes('appearance'))).toBe(true)
    expect(theme.issues.some((issue) => issue.includes('unknown color token'))).toBe(true)
    expect(theme.issues.some((issue) => issue.includes('row-height'))).toBe(true)
    expect(theme.issues.some((issue) => issue.includes('css'))).toBe(true)
  })

  it('keeps the opposite variant without warnings when appearance is fixed', () => {
    const raw = {
      version: 1,
      appearance: 'dark',
      variants: { dark: { colors: { accent: '#00ff00' } }, light: { colors: { accent: '#ff0000' } } }
    }
    const theme = parseThemeObject('fixed', raw, 'user')
    expect(theme.status).toBe('ok')
    expect(theme.issues).toEqual([])
    expect(theme.variants.dark?.colors.accent).toBe('#00ff00')
    expect(theme.variants.light?.colors.accent).toBe('#ff0000')
  })

  it('accepts normalized colors and variants for system appearance', () => {
    const raw = {
      version: 1,
      appearance: 'system',
      variants: { light: { base: { accent: 'rgb(255, 0, 0)' } }, dark: { colors: { accent: '#00ff00' } } }
    }
    const theme = parseThemeObject('system-follow', raw, 'user')
    expect(theme.status).toBe('ok')
    expect(theme.variants.light?.base.accent).toBe('#ff0000')
    expect(theme.variants.dark?.colors.accent).toBe('#00ff00')
  })

  it('allows reserved ids for built-in themes', () => {
    const theme = parseThemeObject('graphite', { version: 1, name: 'Graphite' }, 'builtin')
    expect(theme.status).toBe('ok')
    expect(theme.name).toBe('Graphite')
  })
})

describe('theme css input', () => {
  it('accepts an array of lines and joins it with newlines', () => {
    const theme = parseThemeObject('lines', { version: 1, css: ["a {", "  color: red;", "}", ""] }, 'user')
    expect(theme.status).toBe('ok')
    expect(theme.issues).toEqual([])
    expect(theme.css).toBe("a {\n  color: red;\n}\n")
  })

  it('treats an empty or blank array as no css', () => {
    const empty = parseThemeObject('empty', { version: 1, css: [] }, 'user')
    expect(empty.status).toBe('ok')
    expect(empty.css).toBe('')
    expect(empty.issues).toEqual([])
    const blank = parseThemeObject('blank', { version: 1, css: ["", "   "] }, 'user')
    expect(blank.status).toBe('ok')
    expect(blank.css).toBe('')
    expect(blank.issues).toEqual([])
  })

  it('rejects wrong css types and non-string items', () => {
    const numberCss = parseThemeObject('bad', { version: 1, css: 3 }, 'user')
    expect(numberCss.status).toBe('warning')
    expect(numberCss.css).toBe('')
    expect(numberCss.issues).toContain('css must be a string or an array of strings')
    const mixed = parseThemeObject('mixed', { version: 1, css: ["a {}", 3] }, 'user')
    expect(mixed.status).toBe('warning')
    expect(mixed.css).toBe('')
    expect(mixed.issues).toContain('css[1] must be a string')
  })

  it('reports the array item line and the joined size limit', () => {
    const bad = parseThemeObject('bad-line', { version: 1, css: ["a {}", "b {}", "@import url(x);"] }, 'user')
    expect(bad.css).toBe('')
    expect(bad.issues.some((issue) => issue.startsWith('css was ignored: line 3 uses @import'))).toBe(true)
    const long = parseThemeObject('long', { version: 1, css: ["a {}".padEnd(MAX_CSS_CHARS + 1, ' ')] }, 'user')
    expect(long.css).toBe('')
    expect(long.issues).toContain(`css is longer than ${MAX_CSS_CHARS} characters and was ignored`)
  })
})

describe('parseThemeFile token kinds', () => {
  it('accepts radius shapes, corner shapes, keywords, font weights and variant metrics', () => {
    const raw = {
      version: 1,
      colors: {
        'essential-border': '#123456',
        'essential-active-shadow': '0 0 0 3px var(--focus-ring)'
      },
      metrics: {
        'essential-size': 44,
        'essential-border-width': 1.5,
        'essential-radius': '50% / 30%',
        'essential-avatar-radius': 12,
        'essential-corner-shape': 'superellipse(2)',
        'corner-shape': 'bevel',
        'essential-dropzone-border-style': 'dotted',
        'essential-press-scale': 0.9,
        'font-weight-semibold': 600
      },
      variants: {
        dark: { metrics: { 'essential-border-width': 2, 'essential-radius': 'capsule' } }
      }
    }
    const theme = parseThemeObject('shape', raw, 'user')
    expect(theme.status).toBe('ok')
    expect(theme.issues).toEqual([])
    expect(theme.colors['essential-border']).toBe('#123456')
    expect(theme.colors['essential-active-shadow']).toBe('0 0 0 3px var(--focus-ring)')
    expect(theme.metrics['essential-size']).toBe(44)
    expect(theme.metrics['essential-border-width']).toBe(1.5)
    expect(theme.metrics['essential-radius']).toBe('50% / 30%')
    expect(theme.metrics['essential-avatar-radius']).toBe(12)
    expect(theme.metrics['essential-corner-shape']).toBe('superellipse(2)')
    expect(theme.metrics['corner-shape']).toBe('bevel')
    expect(theme.metrics['essential-dropzone-border-style']).toBe('dotted')
    expect(theme.metrics['essential-press-scale']).toBe(0.9)
    expect(theme.metrics['font-weight-semibold']).toBe(600)
    expect(theme.variants.dark?.metrics['essential-border-width']).toBe(2)
    expect(theme.variants.dark?.metrics['essential-radius']).toBe('capsule')
  })

  it('warns on invalid radius, corner shape, keyword, weight and step values', () => {
    const raw = {
      version: 1,
      metrics: {
        'essential-radius': '50% / nope',
        'essential-avatar-radius': '101%',
        'essential-dropzone-radius': '1000px',
        'corner-shape': 'square',
        'essential-corner-shape': 'superellipse(20)',
        'essential-dropzone-border-style': 'double',
        'font-weight-semibold': 600.5,
        'font-weight-regular': 50,
        'essential-border-width': 1.3,
        'essential-badge-offset': -9,
        'essential-press-scale': 0.5
      }
    }
    const theme = parseThemeObject('bad-shape', raw, 'user')
    expect(theme.status).toBe('warning')
    expect(theme.metrics['essential-radius']).toBeUndefined()
    expect(theme.metrics['essential-avatar-radius']).toBeUndefined()
    expect(theme.metrics['essential-dropzone-radius']).toBeUndefined()
    expect(theme.metrics['essential-corner-shape']).toBeUndefined()
    expect(theme.metrics['essential-dropzone-border-style']).toBeUndefined()
    expect(theme.metrics['font-weight-semibold']).toBeUndefined()
    expect(theme.metrics['essential-border-width']).toBeUndefined()
    expect(theme.metrics['essential-badge-offset']).toBeUndefined()
    expect(theme.metrics['essential-press-scale']).toBeUndefined()
    expect(theme.issues.length).toBe(11)
  })

  it('rejects color tokens in metrics and metric tokens in colors', () => {
    const raw = { version: 1, colors: { 'essential-size': 40 }, metrics: { 'essential-border': '#000000' } }
    const theme = parseThemeObject('wrong-section', raw, 'user')
    expect(theme.status).toBe('warning')
    expect(theme.issues.some((issue) => issue.includes('unknown color token "essential-size"'))).toBe(true)
    expect(theme.issues.some((issue) => issue.includes('unknown metric token "essential-border"'))).toBe(true)
  })

  it('accepts gradients and data images only on background tokens', () => {
    const gradient = 'linear-gradient(to bottom, #3b5998 0, #3b5998 calc(var(--sidebar-header-height) - 1px), transparent var(--sidebar-header-height))'
    const raw = {
      version: 1,
      colors: {
        'sidebar-bg': gradient,
        'panel-bg': "url('data:image/png;base64,AAAA')",
        'chrome-bg': 'radial-gradient(#000000, #ffffff)',
        label: 'linear-gradient(#000000, #ffffff)',
        separator: 'url(data:image/png;base64,AAAA)'
      },
      regions: { sidebar: { colors: { 'sidebar-bg': 'linear-gradient(#000000, #ffffff)' } } }
    }
    const theme = parseThemeObject('gradients', raw, 'user')
    expect(theme.status).toBe('warning')
    expect(theme.colors['sidebar-bg']).toBe(gradient)
    expect(theme.colors['panel-bg']).toBe("url('data:image/png;base64,AAAA')")
    expect(theme.colors['chrome-bg']).toBe('radial-gradient(#000000, #ffffff)')
    expect(theme.colors.label).toBeUndefined()
    expect(theme.colors.separator).toBeUndefined()
    expect(theme.regions.sidebar?.colors['sidebar-bg']).toBe('linear-gradient(#000000, #ffffff)')
    expect(theme.issues.some((issue) => issue.includes('colors.label does not accept gradients'))).toBe(true)
    expect(theme.issues.some((issue) => issue.includes('colors.separator does not accept gradients'))).toBe(true)
  })
})
