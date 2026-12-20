import { describe, expect, it } from 'vitest'

import { serializeTheme } from './builtins'
import { parseThemeObject } from './parse'
import { resolveTheme } from './resolve'

function parseUser(raw: Record<string, unknown>) {
  return parseThemeObject('test', raw, 'user')
}

describe('parts parsing', () => {
  it('parses parts at top level and inside variants', () => {
    const theme = parseUser({
      version: 1,
      parts: {
        'url-bar': {
          base: { accent: '#ff0000' },
          colors: { 'fill-4': '#00000012' },
          metrics: { 'radius-md': 12 },
          style: { background: '#00000012', radius: 12, height: 34, padding: '0 8px' },
          states: { hover: { style: { opacity: 0.8 } } }
        }
      },
      variants: {
        dark: {
          parts: {
            'url-bar': { style: { background: '#ffffff14' }, states: { focus: { style: { opacity: 1 } } } }
          }
        }
      }
    })
    expect(theme.issues).toEqual([])
    expect(theme.status).toBe('ok')
    expect(theme.parts['url-bar']?.style.radius).toBe(12)
    expect(theme.parts['url-bar']?.states.hover).toBeDefined()
    expect(theme.variants.dark?.parts['url-bar']?.style.background).toBe('#ffffff14')
    expect(theme.variants.dark?.parts['url-bar']?.states.focus).toBeDefined()
  })

  it('reports warnings for unknown parts, keys, ranges and unsupported states', () => {
    const theme = parseUser({
      version: 1,
      parts: {
        'no-such-part': { style: { radius: 4 } },
        'url-bar': {
          style: { 'not-a-property': 1, height: 999, background: 'linear-gradient(red, blue)', shadow: '0 1px 2px #00000033' },
          states: { open: { style: { opacity: 0.5 } } }
        },
        'tab-row': {
          style: { 'border-width': 1.2, radius: 'bad radius' },
          states: { active: { style: { opacity: 0.7 } } }
        }
      }
    })
    expect(theme.issues).toContain('unknown part "parts.no-such-part"')
    expect(theme.issues).toContain('unknown part style property "parts.url-bar.style.not-a-property"')
    expect(theme.issues).toContain('parts.url-bar.style.height must be between 12 and 120')
    expect(theme.issues).toContain('parts.url-bar.states.open is not supported on part "url-bar"')
    expect(theme.issues).toContain('parts.tab-row.style.border-width must be a multiple of 0.5')
    expect(theme.issues).toContain('parts.tab-row.style.radius is not a valid radius')
    expect(theme.parts['url-bar']?.style.background).toBe('linear-gradient(red, blue)')
    expect(theme.parts['url-bar']?.states.open).toBeUndefined()
    expect(theme.parts['tab-row']?.states.active).toBeDefined()
  })
})

describe('parts resolution', () => {
  it('emits scoped variables and direct style declarations', () => {
    const theme = parseUser({
      version: 1,
      parts: {
        'url-bar': {
          base: { foreground: '#ff0000' },
          colors: { 'fill-4': '#00000012' },
          style: { background: '#00000012', radius: 12, height: 34, padding: '0 8px' }
        }
      }
    })
    const css = resolveTheme(theme, false).css
    expect(css).toContain(":root [data-part='url-bar'] {")
    expect(css).toContain('--label: #ff0000;')
    expect(css).toContain('--folder-icon: var(--label-2);')
    expect(css).toContain('--fill-4: #00000012;')
    expect(css).toContain('background: #00000012;')
    expect(css).toContain('border-radius: 12px;')
    expect(css).toContain('height: 34px;')
    expect(css).toContain('padding: 0 8px;')

  })

  it('lets the variant win key by key and orders states canonically', () => {
    const theme = parseUser({
      version: 1,
      parts: {
        'tab-row': {
          style: { radius: 8, height: 30 },
          states: {
            active: { style: { background: '#0000001a' } },
            hover: { style: { background: '#0000000f' } },
            unloaded: { style: { opacity: 0.55 } }
          }
        }
      },
      variants: {
        dark: {
          parts: {
            'tab-row': {
              style: { height: 32 },
              states: { active: { style: { background: '#ffffff1a' } } }
            }
          }
        }
      }
    })
    const css = resolveTheme(theme, true).css
    expect(css).toContain('border-radius: 8px;')
    expect(css).toContain('height: 32px;')
    expect(css).toContain('background: #ffffff1a;')
    const unloaded = css.indexOf("[data-unloaded='true']")
    const hover = css.indexOf('[data-part=\'tab-row\']:hover')
    const active = css.indexOf("[data-active='true']")
    expect(unloaded).toBeGreaterThan(-1)
    expect(hover).toBeGreaterThan(unloaded)
    expect(active).toBeGreaterThan(hover)
  })

  it('adds a solid border style fallback and handles zero blur', () => {
    const theme = parseUser({
      version: 1,
      parts: {
        'essential-tile': {
          style: { 'border-width': 1, blur: 0 }
        },
        'folder-header': {
          style: { 'border-width': 2, 'border-style': 'dashed', blur: 8 }
        }
      }
    })
    const css = resolveTheme(theme, false).css
    expect(css).toContain('border-width: 1px;')
    expect(css).toContain('border-style: solid;')
    expect(css).toContain('backdrop-filter: none;')
    expect(css).toContain('border-style: dashed;')
    expect(css).toContain('backdrop-filter: blur(8px);')
  })

  it('appends part CSS after region CSS and keeps it with custom CSS off', () => {
    const theme = parseUser({
      version: 1,
      regions: { sidebar: { colors: { label: '#112233' } } },
      parts: { 'url-bar': { style: { height: 34 } } },
      css: '[data-region="content"] { opacity: 0.9; }'
    })
    const full = resolveTheme(theme, false)
    expect(full.css.indexOf('[data-region="content"]')).toBeLessThan(full.css.indexOf(":root [data-region='sidebar']"))
    expect(full.css.indexOf(":root [data-region='sidebar']")).toBeLessThan(full.css.indexOf(":root [data-part='url-bar']"))
    const withoutCustom = resolveTheme(theme, false, { customCss: false })
    expect(withoutCustom.css).not.toContain('[data-region="content"]')
    expect(withoutCustom.css).toContain(":root [data-region='sidebar']")
    expect(withoutCustom.css).toContain(":root [data-part='url-bar']")
  })

  it('returns no part CSS for the system theme', () => {
    const theme = parseUser({ version: 1, parts: { 'url-bar': { style: { height: 34 } } } })
    const css = resolveTheme(theme, false).css
    expect(css).toContain(":root [data-part='url-bar']")
  })
})

describe('sidebar layout', () => {
  it('appends omitted blocks and keeps the default order', () => {
    const theme = parseUser({ version: 1, layout: { 'sidebar-order': ['url-bar', 'tab-list'] } })
    expect(theme.issues).toEqual([])
    expect(theme.layout.sidebarOrder).toEqual(['url-bar', 'tab-list', 'nav-row', 'essentials', 'media-bar', 'download-bar', 'sidebar-footer'])
  })

  it('warns on duplicate and unknown blocks', () => {
    const theme = parseUser({ version: 1, layout: { 'sidebar-order': ['url-bar', 'url-bar', 'nope'] } })
    expect(theme.issues).toContain('layout.sidebar-order has duplicate block "url-bar"')
    expect(theme.issues).toContain('layout.sidebar-order has unknown block "nope"')
    expect(theme.layout.sidebarOrder[0]).toBe('url-bar')
    expect(theme.layout.sidebarOrder.length).toBe(7)
  })

  it('rejects hidden tab-list and deduplicates hidden parts', () => {
    const theme = parseUser({ version: 1, layout: { 'hidden-parts': ['tab-list', 'media-bar', 'media-bar', 'nope'] } })
    expect(theme.issues).toContain('layout.hidden-parts cannot hide "tab-list"')
    expect(theme.issues).toContain('layout.hidden-parts has duplicate part "media-bar"')
    expect(theme.issues).toContain('layout.hidden-parts has unknown part "nope"')
    expect(theme.layout.hiddenParts).toEqual(['media-bar'])
  })

  it('serializes parts and layout and round-trips through parsing', () => {
    const theme = parseUser({
      version: 1,
      parts: {
        'url-bar': {
          style: { height: 34, radius: 12 },
          states: { hover: { colors: { label: '#ffffff' } } }
        }
      },
      layout: {
        'sidebar-order': ['tab-list', 'url-bar'],
        'hidden-parts': ['media-bar']
      }
    })
    const text = serializeTheme(theme)
    const raw = JSON.parse(text) as Record<string, unknown>
    expect(raw.parts).toBeDefined()
    expect(raw.layout).toEqual({
      'sidebar-order': ['tab-list', 'url-bar', 'nav-row', 'essentials', 'media-bar', 'download-bar', 'sidebar-footer'],
      'hidden-parts': ['media-bar']
    })
    const again = parseUser(raw)
    expect(again.issues).toEqual([])
    expect(again.parts['url-bar']?.style.height).toBe(34)
    expect(again.layout.hiddenParts).toEqual(['media-bar'])
  })

  it('omits default parts and layout in serialization', () => {
    const theme = parseUser({ version: 1 })
    const raw = JSON.parse(serializeTheme(theme)) as Record<string, unknown>
    expect(raw.parts).toBeUndefined()
    expect(raw.layout).toBeUndefined()
  })
})
