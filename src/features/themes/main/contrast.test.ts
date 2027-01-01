import { describe, expect, it } from 'vitest'

import { SYSTEM_FALLBACK_DARK, SYSTEM_FALLBACK_LIGHT, SYSTEM_PROFILE_COLORS_DARK, SYSTEM_PROFILE_COLORS_LIGHT } from '@/shared/common/systemColors'

import { getBuiltinThemes } from './builtins'
import { composite, contrastRatio as colorContrast, formatColor, parseColor } from '@/shared/common/color'
import type { ParsedTheme } from './parse'
import { regionVarsForTheme, resolveTheme, supportsSlot } from './resolve'
import { COLOR_TOKENS, SYSTEM_THEME_ID, findMetricToken, tokenDefault } from './tokens'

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
  haze: 'full',
  'terminal-paper': 'full',
  'high-contrast': 'strict',
  dusk: 'full',
  dune: 'full',
  glass: 'full'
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
    { token: 'private', min: 3, on: 'surfaces' },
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
    { token: 'private', min: 3, on: 'surfaces' },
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
    { token: 'private', min: 4.5, on: 'surfaces' },
    { token: 'profile-*', min: 4.5, on: 'surfaces' }
  ]
}

const SYSTEM_RULES_TIER: ContrastTier = 'full'
const ACTIVE_ROW_DISTINCTION = 1.4
const GRADIENT_COLOR_PATTERN = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]+\)/g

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
    throw new Error(`invalid color ${foreground} or ${background}`)
  }
  return colorContrast(front, back)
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

function resolveAllVars(vars: Record<string, string>): Record<string, string> {
  const resolved: Record<string, string> = {}
  for (const [name, value] of Object.entries(vars)) {
    resolved[name] = resolveVar(vars, value)
  }
  return resolved
}

function systemVars(dark: boolean): Record<string, string> {
  const vars: Record<string, string> = {}
  for (const token of COLOR_TOKENS) {
    vars[token.name] = String(tokenDefault(token, dark))
  }
  const fallback = dark ? SYSTEM_FALLBACK_DARK : SYSTEM_FALLBACK_LIGHT
  const profiles = dark ? SYSTEM_PROFILE_COLORS_DARK : SYSTEM_PROFILE_COLORS_LIGHT
  Object.assign(vars, fallback)
  for (const [name, value] of Object.entries(profiles)) {
    vars[`profile-${name}`] = value
  }
  return resolveAllVars(vars)
}

function opaqueSurface(value: string | undefined, fallback: string): string {
  if (value === undefined || value === 'transparent') {
    return fallback
  }
  const parsed = parseColor(value)
  if (!parsed) {
    return fallback
  }
  if (parsed.a < 1) {
    return toOpaque(value, fallback)
  }
  return formatColor(parsed)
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
  if (chromeBg !== undefined && chromeBg !== 'transparent') {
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

function colorStops(value: string, base: string): string[] {
  const stops = value.match(GRADIENT_COLOR_PATTERN)
  if (!stops) {
    return []
  }
  const colors: string[] = []
  for (const stop of stops) {
    const opaque = toOpaque(stop, base)
    if (!colors.includes(opaque)) {
      colors.push(opaque)
    }
  }
  return colors
}

function sidebarBackgrounds(vars: Record<string, string>): [string, string][] {
  const windowBg = opaqueSurface(vars['window-bg'], vars['window-bg'])
  const chromeBg = opaqueSurface(vars['chrome-bg'], windowBg)
  const base = chromeBg
  let raw = vars['sidebar-bg']
  if (raw !== undefined) {
    raw = resolveVar(vars, raw)
  }
  if (raw === undefined || raw === 'transparent') {
    raw = vars['chrome-bg']
  }
  if (raw === undefined || raw === 'transparent') {
    return [['window-bg', windowBg]]
  }
  if (raw.includes('gradient(')) {
    const backgrounds: [string, string][] = []
    for (const stop of colorStops(raw, windowBg)) {
      backgrounds.push([`sidebar-bg gradient ${stop}`, stop])
    }
    if (backgrounds.length > 0) {
      return backgrounds
    }
    return [['chrome-bg', base]]
  }
  return [['sidebar-bg', toOpaque(raw, base)]]
}

function ruleBackgrounds(rule: ContrastRule, vars: Record<string, string>): [string, string][] {
  if (rule.on === 'surfaces') {
    return Object.entries(surfacesFor(vars))
  }
  if (rule.on === 'content') {
    const surfaces = surfacesFor(vars)
    const backgrounds: [string, string][] = []
    if (surfaces['window-bg'] !== undefined) {
      backgrounds.push(['window-bg', surfaces['window-bg']])
    }
    if (surfaces['text-bg'] !== undefined) {
      backgrounds.push(['text-bg', surfaces['text-bg']])
    }
    return backgrounds
  }
  const tokenValue = vars[rule.on]
  if (tokenValue === undefined) {
    return []
  }
  const surfaces = surfacesFor(vars)
  let base = surfaces['chrome-bg']
  if (base === undefined) {
    base = surfaces['window-bg']
  }
  return [[rule.on, toOpaque(tokenValue, base)]]
}

function ruleApplies(id: string, rule: ContrastRule): boolean {
  if (id === SYSTEM_THEME_ID && rule.token === 'selection-text' && rule.on === 'accent') {
    return false
  }
  return true
}

function evaluateRules(id: string, rawVars: Record<string, string>, tier: ContrastTier, dark: boolean): string[] {
  const failures: string[] = []
  const vars = resolveAllVars(rawVars)
  let mode = 'light'
  if (dark) {
    mode = 'dark'
  }
  for (const rule of TIER_RULES[tier]) {
    if (!ruleApplies(id, rule)) {
      continue
    }
    let backgrounds = ruleBackgrounds(rule, vars)
    if (backgrounds.length === 0) {
      if (rule.on === 'selection' || rule.on === 'accent') {
        failures.push(`${id} ${mode} missing ${rule.on}`)
        continue
      }
      continue
    }
    for (const token of ruleTokens(rule)) {
      const rawValue = vars[token]
      if (rawValue === undefined) {
        failures.push(`${id} ${mode} missing ${token}`)
        continue
      }
      const value = resolveVar(vars, rawValue)
      for (const background of backgrounds) {
        const ratio = contrastRatio(value, background[1])
        if (ratio < rule.min) {
          failures.push(`${id} ${mode} ${token} on ${background[0]}: ${ratio.toFixed(2)} < ${rule.min}`)
        }
      }
    }
  }
  return failures
}

function evaluateSidebar(
  id: string,
  rawVars: Record<string, string>,
  sidebarVars: Record<string, string>,
  tier: ContrastTier,
  dark: boolean
): string[] {
  const failures: string[] = []
  const vars = resolveAllVars({ ...rawVars, ...sidebarVars })
  const backgrounds = sidebarBackgrounds(vars)
  let mode = 'light'
  if (dark) {
    mode = 'dark'
  }
  for (const rule of TIER_RULES[tier]) {
    if (rule.on === 'content' || !ruleApplies(id, rule)) {
      continue
    }
    let testBackgrounds = backgrounds
    if (rule.on === 'selection' || rule.on === 'accent') {
      const tokenValue = vars[rule.on]
      if (tokenValue === undefined) {
        failures.push(`${id} ${mode} sidebar missing ${rule.on}`)
        continue
      }
      const surfaces = surfacesFor(vars)
      let base = surfaces['chrome-bg']
      if (base === undefined) {
        base = surfaces['window-bg']
      }
      testBackgrounds = [[`sidebar ${rule.on}`, toOpaque(tokenValue, base)]]
    }
    for (const token of ruleTokens(rule)) {
      const rawValue = vars[token]
      if (rawValue === undefined) {
        failures.push(`${id} ${mode} sidebar missing ${token}`)
        continue
      }
      const value = resolveVar(vars, rawValue)
      for (const background of testBackgrounds) {
        const ratio = contrastRatio(value, background[1])
        if (ratio < rule.min) {
          failures.push(`${id} ${mode} sidebar ${token} on ${background[0]}: ${ratio.toFixed(2)} < ${rule.min}`)
        }
      }
    }
  }
  return failures
}

function evaluateActiveRow(
  id: string,
  rawVars: Record<string, string>,
  tier: ContrastTier,
  dark: boolean,
  cssHandlesRow: boolean,
  enforceDistinction: boolean
): string[] {
  const failures: string[] = []
  const vars = resolveAllVars(rawVars)
  const backgrounds = sidebarBackgrounds(vars)
  let labelMin = 7
  for (const rule of TIER_RULES[tier]) {
    if (rule.on === 'surfaces' && rule.token === 'label') {
      labelMin = rule.min
    }
  }
  const fill = vars['fill-1']
  const label = vars.label
  if (fill === undefined || label === undefined) {
    return failures
  }
  let mode = 'light'
  if (dark) {
    mode = 'dark'
  }
  for (const [name, sidebar] of backgrounds) {
    const row = toOpaque(fill, sidebar)
    const ratio = contrastRatio(label, row)
    if (ratio < labelMin) {
      failures.push(`${id} ${mode} active row label on ${name}: ${ratio.toFixed(2)} < ${labelMin}`)
    }
    if (enforceDistinction && !cssHandlesRow) {
      const distinction = contrastRatio(row, sidebar)
      if (distinction < ACTIVE_ROW_DISTINCTION) {
        failures.push(
          `${id} ${mode} active row on ${name}: ${distinction.toFixed(2)} < ${ACTIVE_ROW_DISTINCTION}`
        )
      }
    }
  }
  return failures
}

function evaluatePanelHeader(id: string, rawVars: Record<string, string>, tier: ContrastTier, dark: boolean): string[] {
  const failures: string[] = []
  const vars = resolveAllVars(rawVars)
  const surfaces = surfacesFor(vars)
  const surface = surfaces['chrome-bg'] ?? surfaces['window-bg']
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
      failures.push(`${id} ${mode} panel header missing ${rule.token}`)
      continue
    }
    const ratio = contrastRatio(resolveVar(vars, value), surface)
    if (ratio < rule.min) {
      failures.push(`${id} ${mode} panel header ${rule.token}: ${ratio.toFixed(2)} < ${rule.min}`)
    }
  }
  return failures
}

function evaluatePanel(id: string, rawVars: Record<string, string>, tier: ContrastTier, dark: boolean): string[] {
  const failures: string[] = []
  const vars = resolveAllVars(rawVars)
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
      failures.push(`${id} ${mode} panel missing ${rule.token}`)
      continue
    }
    const ratio = contrastRatio(resolveVar(vars, value), surface)
    if (ratio < rule.min) {
      failures.push(`${id} ${mode} ${rule.token} on panel-bg: ${ratio.toFixed(2)} < ${rule.min}`)
    }
  }
  return failures
}

function cssHandlesActiveRow(theme: ParsedTheme): boolean {
  return /\[data-part='tab-row'\]\[data-active='true'\]/.test(theme.css)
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

  it('declares private in every mode a built-in theme supports', () => {
    const failures: string[] = []
    for (const theme of getBuiltinThemes()) {
      for (const dark of modesFor(theme)) {
        const vars = resolveTheme(theme, dark).vars
        if (vars.private === undefined) {
          const mode = dark ? 'dark' : 'light'
          failures.push(`${theme.id} ${mode} missing private`)
        }
      }
    }
    expect(failures).toEqual([])
  })

  it('meets the contrast thresholds of every tier', () => {
    const failures: string[] = []
    for (const theme of getBuiltinThemes()) {
      const tier = THEME_TIERS[theme.id]
      for (const dark of modesFor(theme)) {
        const resolved = resolveTheme(theme, dark).vars
        const regions = regionVarsForTheme(theme, dark)
        for (const failure of evaluateRules(theme.id, resolved, tier, dark)) {
          failures.push(failure)
        }
        for (const failure of evaluateSidebar(theme.id, resolved, regions.sidebar ?? {}, tier, dark)) {
          failures.push(failure)
        }
        for (const failure of evaluateActiveRow(theme.id, resolved, tier, dark, cssHandlesActiveRow(theme), true)) {
          failures.push(failure)
        }
        for (const failure of evaluatePanelHeader(theme.id, resolved, tier, dark)) {
          failures.push(failure)
        }
        for (const failure of evaluatePanel(theme.id, resolved, tier, dark)) {
          failures.push(failure)
        }
      }
    }
    expect(failures).toEqual([])
  })

  it('keeps the System fallback colors readable in both modes', () => {
    const failures: string[] = []
    for (const dark of [false, true]) {
      const vars = systemVars(dark)
      for (const failure of evaluateRules(SYSTEM_THEME_ID, vars, SYSTEM_RULES_TIER, dark)) {
        failures.push(failure)
      }
      for (const failure of evaluateSidebar(SYSTEM_THEME_ID, vars, {}, SYSTEM_RULES_TIER, dark)) {
        failures.push(failure)
      }
      for (const failure of evaluateActiveRow(SYSTEM_THEME_ID, vars, SYSTEM_RULES_TIER, dark, false, false)) {
        failures.push(failure)
      }
      for (const failure of evaluatePanelHeader(SYSTEM_THEME_ID, vars, SYSTEM_RULES_TIER, dark)) {
        failures.push(failure)
      }
    }
    expect(failures).toEqual([])
  })

  it('keeps unloaded tab text readable with tab-unloaded-opacity', () => {
    const failures: string[] = []
    const token = findMetricToken('tab-unloaded-opacity')
    const targets: { id: string; rawVars: Record<string, string>; sidebarVars: Record<string, string>; dark: boolean }[] = []
    for (const theme of getBuiltinThemes()) {
      for (const dark of modesFor(theme)) {
        targets.push({
          id: theme.id,
          rawVars: resolveTheme(theme, dark).vars,
          sidebarVars: regionVarsForTheme(theme, dark).sidebar ?? {},
          dark
        })
      }
    }
    for (const dark of [false, true]) {
      targets.push({ id: SYSTEM_THEME_ID, rawVars: systemVars(dark), sidebarVars: {}, dark })
    }
    for (const target of targets) {
      const vars = resolveAllVars({ ...target.rawVars, ...target.sidebarVars })
      const label = vars['label']
      if (label === undefined) {
        continue
      }
      let opacity = 0.7
      if (token !== undefined) {
        opacity = Number(tokenDefault(token, target.dark))
      }
      const opacityValue = vars['tab-unloaded-opacity']
      if (opacityValue !== undefined) {
        opacity = Number(opacityValue)
      }
      const unloaded = withAlphaMultiplied(label, opacity)
      const backgrounds: [string, string][] = [
        ...Object.entries(surfacesFor(vars)),
        ...sidebarBackgrounds(vars)
      ]
      let mode = 'light'
      if (target.dark) {
        mode = 'dark'
      }
      for (const [name, background] of backgrounds) {
        const ratio = contrastRatio(unloaded, background)
        if (ratio < 4.5) {
          failures.push(`${target.id} ${mode} unloaded label on ${name}: ${ratio.toFixed(2)} < 4.5`)
        }
      }
    }
    expect(failures).toEqual([])
  })
})
