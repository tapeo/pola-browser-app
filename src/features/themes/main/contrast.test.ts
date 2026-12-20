import { describe, expect, it } from 'vitest'

import { getBuiltinThemes } from './builtins'
import { formatColor, parseColor } from './color'
import type { Rgba } from './color'
import type { ParsedTheme } from './parse'
import { regionVarsForTheme, resolveTheme, supportsSlot } from './resolve'
import { findMetricToken } from './tokens'

type ContrastTier = 'standard' | 'full' | 'strict'
type RuleBackground = 'surfaces' | 'content' | 'selection' | 'accent'

interface ContrastRule {
  token: string
  min: number
  on: RuleBackground
}

const PROFILE_TOKENS = [
  'profile-red',
  'profile-orange',
  'profile-yellow',
  'profile-green',
  'profile-teal',
  'profile-blue',
  'profile-purple',
  'profile-pink'
]

const THEME_TIERS: Record<string, ContrastTier> = {
  plum: 'full',
  graphite: 'full',
  dusk: 'standard',
  gallery: 'standard',
  paper: 'full',
  fjord: 'full',
  'terminal-paper': 'full',
  dossier: 'full',
  blueprint: 'full',
  risograph: 'full',
  haze: 'full',
  'high-contrast': 'strict'
}

const TIER_RULES: Record<ContrastTier, ContrastRule[]> = {
  standard: [
    { token: 'label', min: 7, on: 'surfaces' },
    { token: 'label-2', min: 4.5, on: 'surfaces' },
    { token: 'label-3', min: 1.8, on: 'surfaces' },
    { token: 'placeholder', min: 1.8, on: 'surfaces' },
    { token: 'link', min: 4.5, on: 'content' },
    { token: 'accent', min: 3, on: 'surfaces' },
    { token: 'focus-ring', min: 1.5, on: 'surfaces' },
    { token: 'selection-text', min: 4.5, on: 'selection' },
    { token: 'selection-text', min: 3, on: 'accent' },
    { token: 'profile-*', min: 3, on: 'surfaces' }
  ],
  full: [
    { token: 'label', min: 7, on: 'surfaces' },
    { token: 'label-2', min: 4.5, on: 'surfaces' },
    { token: 'label-3', min: 3, on: 'surfaces' },
    { token: 'placeholder', min: 3, on: 'surfaces' },
    { token: 'link', min: 4.5, on: 'content' },
    { token: 'accent', min: 3, on: 'surfaces' },
    { token: 'focus-ring', min: 3, on: 'surfaces' },
    { token: 'selection-text', min: 4.5, on: 'selection' },
    { token: 'selection-text', min: 4.5, on: 'accent' },
    { token: 'profile-*', min: 3, on: 'surfaces' }
  ],
  strict: [
    { token: 'label', min: 12, on: 'surfaces' },
    { token: 'label-2', min: 7, on: 'surfaces' },
    { token: 'label-3', min: 4.5, on: 'surfaces' },
    { token: 'placeholder', min: 4.5, on: 'surfaces' },
    { token: 'link', min: 7, on: 'content' },
    { token: 'accent', min: 4.5, on: 'surfaces' },
    { token: 'focus-ring', min: 4.5, on: 'surfaces' },
    { token: 'selection-text', min: 7, on: 'selection' },
    { token: 'selection-text', min: 7, on: 'accent' },
    { token: 'separator', min: 3, on: 'surfaces' },
    { token: 'profile-*', min: 4.5, on: 'surfaces' }
  ]
}

function channelToLinear(value: number): number {
  const normalized = value / 255
  if (normalized <= 0.04045) {
    return normalized / 12.92
  }
  return ((normalized + 0.055) / 1.055) ** 2.4
}

function relativeLuminance(color: Rgba): number {
  return 0.2126 * channelToLinear(color.r) + 0.7152 * channelToLinear(color.g) + 0.0722 * channelToLinear(color.b)
}

function composite(foreground: Rgba, background: Rgba): Rgba {
  if (background.a < 1) {
    throw new Error('background must be opaque')
  }
  const alpha = foreground.a
  return {
    r: foreground.r * alpha + background.r * (1 - alpha),
    g: foreground.g * alpha + background.g * (1 - alpha),
    b: foreground.b * alpha + background.b * (1 - alpha),
    a: 1
  }
}

function toOpaque(value: string, base: string): string {
  const foreground = parseColor(value)
  const background = parseColor(base)
  if (!foreground || !background) {
    throw new Error(`invalid color ${value} or ${base}`)
  }
  return formatColor(composite(foreground, background))
}

function contrastRatio(foreground: string, background: string): number {
  const front = parseColor(foreground)
  const back = parseColor(background)
  if (!front || !back) {
    throw new Error('invalid color')
  }
  const mixed = composite(front, back)
  const first = relativeLuminance(mixed)
  const second = relativeLuminance(back)
  const max = Math.max(first, second)
  const min = Math.min(first, second)
  return (max + 0.05) / (min + 0.05)
}

function withAlphaMultiplied(value: string, factor: number): string {
  const color = parseColor(value)
  if (!color) {
    return value
  }
  return formatColor({ ...color, a: color.a * factor })
}

function modesFor(theme: ParsedTheme): boolean[] {
  const modes: boolean[] = []
  if (supportsSlot(theme, 'light')) {
    modes.push(false)
  }
  if (supportsSlot(theme, 'dark')) {
    modes.push(true)
  }
  return modes
}

function surfacesFor(vars: Record<string, string>): Record<string, string> {
  const windowBg = vars['window-bg']
  if (!windowBg) {
    throw new Error('missing window-bg')
  }
  const windowColor = parseColor(windowBg)
  if (!windowColor || windowColor.a < 1) {
    throw new Error('window-bg must be opaque')
  }
  const surfaces: Record<string, string> = { 'window-bg': formatColor(windowColor) }
  const textBg = vars['text-bg']
  if (!textBg) {
    throw new Error('missing text-bg')
  }
  surfaces['text-bg'] = toOpaque(textBg, surfaces['window-bg'])
  const chromeBg = vars['chrome-bg']
  if (chromeBg !== undefined) {
    surfaces['chrome-bg'] = toOpaque(chromeBg, surfaces['window-bg'])
  }
  return surfaces
}

function ruleTokens(rule: ContrastRule): string[] {
  if (rule.token === 'profile-*') {
    return PROFILE_TOKENS
  }
  return [rule.token]
}

function backgroundValue(vars: Record<string, string>, surfaces: Record<string, string>, rule: ContrastRule): string | null {
  if (rule.on === 'selection' || rule.on === 'accent') {
    const tokenValue = vars[rule.on]
    if (tokenValue === undefined) {
      return null
    }
    let base = surfaces['chrome-bg']
    if (base === undefined) {
      base = surfaces['window-bg']
    }
    return toOpaque(tokenValue, base)
  }
  return null
}

function evaluateRules(theme: ParsedTheme, tier: ContrastTier, dark: boolean): string[] {
  const failures: string[] = []
  const resolved = resolveTheme(theme, dark).vars
  const surfaces = surfacesFor(resolved)
  let mode = 'light'
  if (dark) {
    mode = 'dark'
  }
  for (const rule of TIER_RULES[tier]) {
    const tokens = ruleTokens(rule)
    let backgrounds: [string, string][] = []
    if (rule.on === 'surfaces') {
      backgrounds = Object.entries(surfaces)
    } else if (rule.on === 'content') {
      const contentBackgrounds: [string, string][] = []
      const windowBg = surfaces['window-bg']
      const textBg = surfaces['text-bg']
      if (windowBg !== undefined) {
        contentBackgrounds.push(['window-bg', windowBg])
      }
      if (textBg !== undefined) {
        contentBackgrounds.push(['text-bg', textBg])
      }
      backgrounds = contentBackgrounds
    } else {
      const background = backgroundValue(resolved, surfaces, rule)
      if (background === null) {
        if (tier !== 'standard') {
          failures.push(`${theme.id} ${mode} missing ${rule.on}`)
        }
        continue
      }
      backgrounds = [[rule.on, background]]
    }
    for (const token of tokens) {
      const value = resolved[token]
      if (value === undefined) {
        if (tier !== 'standard') {
          failures.push(`${theme.id} ${mode} missing ${token}`)
        }
        continue
      }
      for (const background of backgrounds) {
        const ratio = contrastRatio(value, background[1])
        if (ratio < rule.min) {
          failures.push(`${theme.id} ${mode} ${token} on ${background[0]}: ${ratio.toFixed(2)} < ${rule.min}`)
        }
      }
    }
  }
  return failures
}


function resolveVar(vars: Record<string, string>, value: string): string {
  let current = value
  for (let step = 0; step < 5; step += 1) {
    const match = /^var\(--([a-z0-9-]+)\)$/.exec(current.trim())
    if (!match) {
      return current
    }
    const next = vars[match[1]]
    if (next === undefined || next === current) {
      return current
    }
    current = next
  }
  return current
}

function evaluateRegionContrast(theme: ParsedTheme, tier: ContrastTier, dark: boolean): string[] {
  const failures: string[] = []
  const resolved = resolveTheme(theme, dark).vars
  const regions = regionVarsForTheme(theme, dark)
  const sidebarVars = regions.sidebar
  if (!sidebarVars) {
    return failures
  }
  const rawBackground = sidebarVars['sidebar-bg']
  if (rawBackground === undefined) {
    return failures
  }
  const parsed = parseColor(rawBackground)
  if (!parsed || parsed.a < 1) {
    // Gradients, images and translucent paints cannot be measured by a single ratio; the text under them sits on chrome-bg, checked above.
    return failures
  }
  const sidebarBg = formatColor(parsed)
  const vars: Record<string, string> = { ...resolved, ...sidebarVars }
  let mode = 'light'
  if (dark) {
    mode = 'dark'
  }
  for (const rule of TIER_RULES[tier]) {
    if (rule.on === 'content') {
      continue
    }
    let backgrounds: [string, string][] = []
    if (rule.on === 'surfaces') {
      backgrounds = [['sidebar-bg', sidebarBg]]
    } else {
      const surfaceValue = vars[rule.on]
      if (surfaceValue === undefined) {
        if (tier !== 'standard') {
          failures.push(`${theme.id} ${mode} sidebar missing ${rule.on}`)
        }
        continue
      }
      const opaque = toOpaque(resolveVar(vars, surfaceValue), sidebarBg)
      backgrounds = [[rule.on, opaque]]
    }
    for (const token of ruleTokens(rule)) {
      const value = vars[token]
      if (value === undefined) {
        if (tier !== 'standard') {
          failures.push(`${theme.id} ${mode} sidebar missing ${token}`)
        }
        continue
      }
      for (const background of backgrounds) {
        const ratio = contrastRatio(resolveVar(vars, value), background[1])
        if (ratio < rule.min) {
          failures.push(`${theme.id} ${mode} ${token} in sidebar on ${background[0]}: ${ratio.toFixed(2)} < ${rule.min}`)
        }
      }
    }
  }
  return failures
}

function evaluatePanelContrast(theme: ParsedTheme, tier: ContrastTier, dark: boolean): string[] {
  const failures: string[] = []
  const vars = resolveTheme(theme, dark).vars
  const panelBg = vars['panel-bg']
  if (panelBg === undefined || panelBg === 'var(--text-bg)') {
    return failures
  }
  const textBg = vars['text-bg']
  if (panelBg === textBg) {
    return failures
  }
  const windowBg = vars['window-bg']
  if (windowBg === undefined) {
    return failures
  }
  const windowColor = parseColor(windowBg)
  const panelColor = parseColor(panelBg)
  if (!windowColor || !panelColor || windowColor.a < 1) {
    return failures
  }
  const surface = formatColor(composite(panelColor, windowColor))
  let mode = 'light'
  if (dark) {
    mode = 'dark'
  }
  for (const rule of TIER_RULES[tier]) {
    if (rule.on !== 'surfaces' || (rule.token !== 'label' && rule.token !== 'label-2')) {
      continue
    }
    const value = vars[rule.token]
    if (value === undefined) {
      if (tier !== 'standard') {
        failures.push(`${theme.id} ${mode} panel missing ${rule.token}`)
      }
      continue
    }
    const ratio = contrastRatio(resolveVar(vars, value), surface)
    if (ratio < rule.min) {
      failures.push(`${theme.id} ${mode} ${rule.token} on panel-bg: ${ratio.toFixed(2)} < ${rule.min}`)
    }
  }
  return failures
}

describe('wcag contrast helpers', () => {
  it('computes luminance ratios', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 2)
    expect(contrastRatio('#00000080', '#ffffff')).toBeCloseTo(4.0, 2)
  })
})

describe('built-in contrasting tiers', () => {
  it('assigns a tier to every built-in', () => {
    const ids = getBuiltinThemes().map((theme) => theme.id).sort()
    const tierIds = Object.keys(THEME_TIERS).sort()
    expect(ids).toEqual(tierIds)
  })

  it('defines opaque window and text surfaces in every mode', () => {
    for (const theme of getBuiltinThemes()) {
      for (const dark of modesFor(theme)) {
        const vars = resolveTheme(theme, dark).vars
        const surfaces = surfacesFor(vars)
        expect(surfaces['window-bg']).toBeDefined()
        expect(surfaces['text-bg']).toBeDefined()
      }
    }
  })

  it('meets the contrast thresholds of every tier', () => {
    const failures: string[] = []
    for (const theme of getBuiltinThemes()) {
      const tier = THEME_TIERS[theme.id]
      for (const dark of modesFor(theme)) {
        for (const failure of evaluateRules(theme, tier, dark)) {
          failures.push(failure)
        }
        for (const failure of evaluateRegionContrast(theme, tier, dark)) {
          failures.push(failure)
        }
        for (const failure of evaluatePanelContrast(theme, tier, dark)) {
          failures.push(failure)
        }
      }
    }
    expect(failures).toEqual([])
  })

  it('keeps unloaded tab text readable with tab-unloaded-opacity', () => {
    const failures: string[] = []
    const token = findMetricToken('tab-unloaded-opacity')
    for (const theme of getBuiltinThemes()) {
      const tier = THEME_TIERS[theme.id]
      const min = tier === 'strict' ? 4.5 : 3
      for (const dark of modesFor(theme)) {
        const resolved = resolveTheme(theme, dark).vars
        const label = resolved['label']
        if (label === undefined) {
          continue
        }
        const opacityValue = resolved['tab-unloaded-opacity']
        let opacity = 0.55
        if (token !== undefined && typeof token.default === 'number') {
          opacity = token.default
        }
        if (opacityValue !== undefined) {
          opacity = Number(opacityValue)
        }
        const unloaded = withAlphaMultiplied(label, opacity)
        const surfaces = surfacesFor(resolved)
        let mode = 'light'
        if (dark) {
          mode = 'dark'
        }
        for (const [name, background] of Object.entries(surfaces)) {
          const ratio = contrastRatio(unloaded, background)
          if (ratio < min) {
            failures.push(`${theme.id} ${mode} unloaded label on ${name}: ${ratio.toFixed(2)} < ${min}`)
          }
        }
      }
    }
    expect(failures).toEqual([])
  })
})
