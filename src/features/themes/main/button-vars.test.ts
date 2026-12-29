import { describe, expect, it } from 'vitest'

import { getBuiltinThemes } from './builtins'
import { composite, contrastRatio, mix, parseColor } from '@/shared/common/color'
import type { Rgba } from '@/shared/common/color'
import { parseThemeObject } from './parse'
import { regionVarsForTheme, resolveTheme, supportsSlot } from './resolve'
import { findColorToken, tokenDefault } from './tokens'

interface ButtonCase {
  state: string
  text: Rgba
  background: Rgba
  disabled: boolean
}

const HOVER_BLEND = 0.06
const PRESSED_BLEND = 0.12

function readColor(vars: Record<string, string>, name: string, dark: boolean): Rgba {
  let value = vars[name]
  if (value === undefined) {
    const token = findColorToken(name)
    if (!token) {
      throw new Error(`unknown token ${name}`)
    }
    value = String(tokenDefault(token, dark))
  }
  const reference = /^var\(--([a-z0-9-]+)\)$/.exec(value)
  if (reference) {
    return readColor(vars, reference[1], dark)
  }
  const color = parseColor(value)
  if (!color) {
    throw new Error(`invalid color ${name}: ${value}`)
  }
  return color
}

function buttonCases(vars: Record<string, string>, surface: Rgba, dark: boolean): ButtonCase[] {
  const read = (name: string): Rgba => readColor(vars, name, dark)
  const on = (name: string): Rgba => composite(read(name), surface)
  const text = read('button-text')
  const base = on('button-bg')
  const plain = read('button-plain-text')
  const primary = read('button-primary-text')
  const disabled = read('button-disabled-text')
  return [
    { state: 'normal', text, background: base, disabled: false },
    { state: 'normal hover', text, background: mix(base, composite(text, base), HOVER_BLEND), disabled: false },
    { state: 'normal pressed', text, background: mix(base, composite(text, base), PRESSED_BLEND), disabled: false },
    { state: 'plain', text: plain, background: surface, disabled: false },
    { state: 'plain hover', text: plain, background: on('fill-4'), disabled: false },
    { state: 'plain pressed', text: plain, background: on('fill-1'), disabled: false },
    { state: 'primary', text: primary, background: on('button-primary-bg'), disabled: false },
    { state: 'primary hover', text: primary, background: on('button-primary-bg-hover'), disabled: false },
    { state: 'disabled', text: disabled, background: on('button-disabled-bg'), disabled: true },
    { state: 'plain disabled', text: disabled, background: surface, disabled: true }
  ]
}

function failuresFor(label: string, vars: Record<string, string>, surfaceName: string, dark: boolean, strict: boolean): string[] {
  const windowBackground = readColor(vars, 'window-bg', dark)
  const surface = composite(readColor(vars, surfaceName, dark), windowBackground)
  const failures: string[] = []
  for (const item of buttonCases(vars, surface, dark)) {
    let min = 4.5
    if (strict) {
      min = 7
    }
    if (item.disabled) {
      min = 3
    }
    if (item.disabled && strict) {
      min = 4.5
    }
    const ratio = contrastRatio(item.text, item.background)
    if (ratio < min) {
      failures.push(`${label} ${item.state} on ${surfaceName}: ${ratio.toFixed(2)} < ${min}`)
    }
  }
  return failures
}

function resolveUser(raw: Record<string, unknown>, dark = false): Record<string, string> {
  return resolveTheme(parseThemeObject('test', { version: 1, ...raw }, 'user'), dark).vars
}

describe('button contrast', () => {
  it('keeps every button state readable with the system defaults', () => {
    const failures: string[] = []
    for (const dark of [false, true]) {
      for (const surface of ['window-bg', 'text-bg']) {
        failures.push(...failuresFor(`system dark=${dark}`, {}, surface, dark, false))
      }
    }
    expect(failures).toEqual([])
  })

  it('keeps every button state readable in every built-in theme and sidebar', () => {
    const failures: string[] = []
    for (const theme of getBuiltinThemes()) {
      const strict = theme.id === 'high-contrast'
      for (const dark of [false, true]) {
        if (dark && !supportsSlot(theme, 'dark')) {
          continue
        }
        if (!dark && !supportsSlot(theme, 'light')) {
          continue
        }
        const vars = resolveTheme(theme, dark).vars
        const label = `${theme.id} dark=${dark}`
        for (const surface of ['window-bg', 'text-bg', 'chrome-bg']) {
          failures.push(...failuresFor(label, vars, surface, dark, strict))
        }
        const sidebar = { ...vars, ...regionVarsForTheme(theme, dark).sidebar }
        const sidebarBackground = parseColor(sidebar['sidebar-bg'] ?? '')
        if (sidebarBackground && sidebarBackground.a === 1) {
          failures.push(...failuresFor(`${label} sidebar`, sidebar, 'sidebar-bg', dark, strict))
        }
      }
    }
    expect(failures).toEqual([])
  })
})

describe('primary button derivation', () => {
  it('uses the accent as is when its text is readable', () => {
    const vars = resolveUser({ base: { accent: '#0040b0' } })
    expect(vars['button-primary-bg']).toBe('#0040b0')
    expect(vars['button-primary-text']).toBe('#ffffff')
  })

  it('shades a mid accent to keep the preferred text', () => {
    const vars = resolveUser({ base: { accent: '#007aff' } })
    expect(vars.accent).toBe('#007aff')
    expect(vars['button-primary-bg']).toBe('#006ee6')
    expect(vars['button-primary-text']).toBe('#ffffff')
  })

  it('switches the text when the accent is too light for it', () => {
    const vars = resolveUser({ colors: { accent: '#ffe066' } })
    expect(vars['button-primary-bg']).toBe('#ffe066')
    expect(vars['button-primary-text']).toBe('#000000')
  })

  it('keeps explicit button colors as written', () => {
    const colors = {
      accent: '#ffe066',
      'button-primary-bg': '#123456',
      'button-primary-bg-hover': '#234567',
      'button-primary-text': '#abcdef'
    }
    expect(resolveUser({ colors })).toMatchObject(colors)
  })

  it('leaves the defaults alone when the theme does not touch the accent', () => {
    const vars = resolveUser({ colors: { label: '#111111' } })
    expect(vars['button-primary-bg']).toBeUndefined()
    expect(vars['button-primary-text']).toBeUndefined()
  })

  it('derives again inside regions and parts that change the accent', () => {
    const theme = parseThemeObject(
      'test',
      {
        version: 1,
        base: { accent: '#0040b0' },
        regions: { sidebar: { colors: { accent: '#ffe066', 'text-bg': '#222222' } } },
        parts: { button: { colors: { accent: '#ffd0e0' } } }
      },
      'user'
    )
    const sidebar = regionVarsForTheme(theme, false).sidebar
    expect(sidebar['button-primary-bg']).toBe('#ffe066')
    expect(sidebar['button-primary-text']).toBe('#000000')
    expect(sidebar['button-bg']).toBe('var(--text-bg)')
    expect(resolveTheme(theme, false).css).toContain('--button-primary-bg: #ffd0e0;')
  })
})
