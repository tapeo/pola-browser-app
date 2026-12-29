import { contrastRatio, contrastText, formatColor, luminance, mix, parseColor, withAlpha } from '@/shared/common/color'
import type { Rgba } from '@/shared/common/color'
import type { ParsedTheme, ThemeBase, ThemeMetricValue, ThemeVariant } from './parse'
import { COMPACT_METRICS, TOKEN_DEFINITIONS, findMetricToken, tokenDefault } from './tokens'
import type { TokenDefinition } from './token-types'
import { concentricRadius, radiusPxValue, tokenCssValue } from './token-format'

const WHITE: Rgba = { r: 255, g: 255, b: 255, a: 1 }
const BLACK: Rgba = { r: 0, g: 0, b: 0, a: 1 }
const ESSENTIAL_BORDER_WIDTH_DEFAULT = 2
const SELECTION_TEXT_MIN_CONTRAST = 3
const ESSENTIAL_PADDING_DEFAULT = 2

export function deriveFromBase(base: ThemeBase): Record<string, string> {
  const vars: Record<string, string> = {}
  let background: Rgba | null = null
  let foreground: Rgba | null = null
  if (base.background !== undefined) {
    background = parseColor(base.background)
  }
  if (base.foreground !== undefined) {
    foreground = parseColor(base.foreground)
  }
  if (background) {
    let surfaceShift = BLACK
    let foregroundFallback = WHITE
    if (luminance(background) >= 0.5) {
      surfaceShift = WHITE
      foregroundFallback = BLACK
    }
    vars['window-bg'] = formatColor(background)
    vars['text-bg'] = formatColor(mix(background, surfaceShift, 0.4))
    if (!foreground) {
      foreground = withAlpha(foregroundFallback, 0.88)
    }
  }
  if (foreground) {
    vars.label = formatColor(foreground)
    vars['label-2'] = formatColor(withAlpha(foreground, 0.55))
    vars['label-3'] = formatColor(withAlpha(foreground, 0.3))
    vars.placeholder = formatColor(withAlpha(foreground, 0.3))
    vars.separator = formatColor(withAlpha(foreground, 0.12))
    vars['fill-1'] = formatColor(withAlpha(foreground, 0.1))
    vars['fill-2'] = formatColor(withAlpha(foreground, 0.08))
    vars['fill-3'] = formatColor(withAlpha(foreground, 0.05))
    vars['fill-4'] = formatColor(withAlpha(foreground, 0.03))
  }
  if (base.accent !== undefined) {
    const accent = parseColor(base.accent)
    if (accent) {
      const accentHex = formatColor(accent)
      vars.accent = accentHex
      vars.selection = accentHex
      vars.link = accentHex
      vars['focus-ring'] = formatColor(withAlpha(accent, 0.5))
      vars['selection-text'] = contrastText(accent)
    }
  }
  return vars
}

export function applySelectionTextVars(vars: Record<string, string>, explicit: Set<string>): void {
  if (!explicit.has('selection') || explicit.has('selection-text')) {
    return
  }
  const selection = vars.selection
  if (selection === undefined) {
    return
  }
  const background = parseColor(selection)
  if (!background) {
    return
  }
  if (contrastRatio(WHITE, background) >= SELECTION_TEXT_MIN_CONTRAST) {
    vars['selection-text'] = '#ffffff'
  } else {
    vars['selection-text'] = '#000000'
  }
}

export function colorVarsForTheme(theme: ParsedTheme, variant: ThemeVariant | undefined): Record<string, string> {
  const base: ThemeBase = { ...theme.base }
  if (variant) {
    Object.assign(base, variant.base)
  }
  const vars = deriveFromBase(base)
  Object.assign(vars, theme.colors)
  if (variant) {
    Object.assign(vars, variant.colors)
  }
  return vars
}

export function metricsToVars(metrics: Record<string, ThemeMetricValue>): Record<string, string> {
  const vars: Record<string, string> = {}
  for (const [name, value] of Object.entries(metrics)) {
    const token = findMetricToken(name)
    if (!token) {
      continue
    }
    vars[name] = tokenCssValue(token.kind, value)
  }
  return vars
}

function metricNumber(metrics: Record<string, ThemeMetricValue>, name: string, fallback: number): number {
  const value = metrics[name]
  if (typeof value === 'number') {
    return value
  }
  return fallback
}

export function applyConcentricAvatar(metrics: Record<string, ThemeMetricValue>): void {
  if (metrics['essential-avatar-radius'] !== undefined) {
    return
  }
  const outer = metrics['essential-radius']
  if (outer === undefined) {
    return
  }
  const outerPx = radiusPxValue(outer)
  if (outerPx === null) {
    return
  }
  const border = metricNumber(metrics, 'essential-border-width', ESSENTIAL_BORDER_WIDTH_DEFAULT)
  const padding = metricNumber(metrics, 'essential-padding', ESSENTIAL_PADDING_DEFAULT)
  metrics['essential-avatar-radius'] = concentricRadius(outerPx, border, padding)
}

export function mergedMetrics(theme: ParsedTheme, variant: ThemeVariant | undefined): Record<string, ThemeMetricValue> {
  const metrics: Record<string, ThemeMetricValue> = {}
  if (theme.layout.density === 'compact') {
    Object.assign(metrics, COMPACT_METRICS)
  }
  Object.assign(metrics, theme.metrics)
  if (variant) {
    Object.assign(metrics, variant.metrics)
  }
  applyConcentricAvatar(metrics)
  return metrics
}

export function explicitTokens(theme: ParsedTheme, variant: ThemeVariant | undefined): Set<string> {
  const explicit = new Set<string>()
  for (const key of Object.keys(theme.colors)) {
    explicit.add(key)
  }
  for (const key of Object.keys(theme.metrics)) {
    explicit.add(key)
  }
  if (variant) {
    for (const key of Object.keys(variant.colors)) {
      explicit.add(key)
    }
    for (const key of Object.keys(variant.metrics)) {
      explicit.add(key)
    }
  }
  return explicit
}

function varDependency(token: TokenDefinition, dark: boolean): string | null {
  const value = tokenDefault(token, dark)
  if (typeof value !== 'string') {
    return null
  }
  const match = /^var\(--([a-z0-9-]+)\)$/.exec(value.trim())
  if (!match) {
    return null
  }
  return match[1]
}

export function propagateDerivedVars(vars: Record<string, string>, dark: boolean, globalExplicit: Set<string>): void {
  let changed = true
  while (changed) {
    changed = false
    for (const token of TOKEN_DEFINITIONS) {
      if (vars[token.name] !== undefined || globalExplicit.has(token.name)) {
        continue
      }
      const dependency = varDependency(token, dark)
      if (dependency !== null && vars[dependency] !== undefined) {
        vars[token.name] = `var(--${dependency})`
        changed = true
      }
    }
  }
}
