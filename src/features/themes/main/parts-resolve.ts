import { applyPrimaryButtonVars } from './button-vars'
import { applyLoadingBarVars } from './loading-bar-vars'
import { PART_NAMES, PART_STATE_ORDER, PART_STYLE_PROPERTIES, stateSelectorSuffix } from './part-registry'
import type { PartStyleProperty, ThemePartName, ThemePartStateKey } from './part-registry'
import type { ParsedTheme, ThemeBase, ThemeMetricValue, ThemePartConfig, ThemePartStateOverride, ThemePartStyle } from './parse'
import { applyConcentricAvatar, applySelectionTextVars, colorVarsForTheme, deriveFromBase, explicitTokens, metricsToVars, propagateDerivedVars } from './resolve-vars'
import { SYSTEM_THEME_ID } from './tokens'
import { tokenCssValue } from './token-format'

interface MergedPart {
  base: ThemeBase
  colors: Record<string, string>
  metrics: Record<string, ThemeMetricValue>
  style: ThemePartStyle
}

interface MergedState {
  colors: Record<string, string>
  metrics: Record<string, ThemeMetricValue>
  style: ThemePartStyle
}

function mergeState(top: ThemePartStateOverride | undefined, mode: ThemePartStateOverride | undefined): MergedState | null {
  if (!top && !mode) {
    return null
  }
  const colors: Record<string, string> = {}
  const metrics: Record<string, ThemeMetricValue> = {}
  const style: ThemePartStyle = {}
  if (top) {
    Object.assign(colors, top.colors)
    Object.assign(metrics, top.metrics)
    Object.assign(style, top.style)
  }
  if (mode) {
    Object.assign(colors, mode.colors)
    Object.assign(metrics, mode.metrics)
    Object.assign(style, mode.style)
  }
  return { colors, metrics, style }
}

function mergePart(top: ThemePartConfig | undefined, mode: ThemePartConfig | undefined): { part: MergedPart; states: Partial<Record<ThemePartStateKey, MergedState>> } {
  const base: ThemeBase = {}
  const colors: Record<string, string> = {}
  const metrics: Record<string, ThemeMetricValue> = {}
  const style: ThemePartStyle = {}
  for (const layer of [top, mode]) {
    if (!layer) {
      continue
    }
    Object.assign(base, layer.base)
    Object.assign(colors, layer.colors)
    Object.assign(metrics, layer.metrics)
    Object.assign(style, layer.style)
  }
  const states: Partial<Record<ThemePartStateKey, MergedState>> = {}
  for (const state of PART_STATE_ORDER) {
    const topState = top ? top.states[state] : undefined
    const modeState = mode ? mode.states[state] : undefined
    const merged = mergeState(topState, modeState)
    if (merged) {
      states[state] = merged
    }
  }
  return { part: { base, colors, metrics, style }, states }
}

function styleValue(property: PartStyleProperty, value: string | number): string | null {
  if (property.name === 'background') {
    return `background: ${String(value)};`
  }
  if (property.name === 'color') {
    return `color: ${String(value)};`
  }
  if (property.name === 'border-color') {
    return `border-color: ${String(value)};`
  }
  if (property.name === 'border-width') {
    return `border-width: ${tokenCssValue('length', value)};`
  }
  if (property.name === 'border-style') {
    return `border-style: ${String(value)};`
  }
  if (property.name === 'radius') {
    return `border-radius: ${tokenCssValue('radius', value)};`
  }
  if (property.name === 'corner-shape') {
    return `corner-shape: ${String(value)};`
  }
  if (property.name === 'shadow') {
    return `box-shadow: ${String(value)};`
  }
  if (property.name === 'padding') {
    if (typeof value === 'number') {
      return `padding: ${tokenCssValue('length', value)};`
    }
    return `padding: ${value};`
  }
  if (property.name === 'gap') {
    return `gap: ${tokenCssValue('length', value)};`
  }
  if (property.name === 'height') {
    return `height: ${tokenCssValue('length', value)};`
  }
  if (property.name === 'opacity') {
    return `opacity: ${String(value)};`
  }
  if (property.name === 'font') {
    return `font-family: ${String(value)};`
  }
  if (property.name === 'font-size') {
    return `font-size: ${tokenCssValue('length', value)};`
  }
  if (property.name === 'font-weight') {
    return `font-weight: ${String(value)};`
  }
  if (property.name === 'blur') {
    if (typeof value === 'number' && value === 0) {
      return 'backdrop-filter: none;'
    }
    return `backdrop-filter: blur(${tokenCssValue('length', value)});`
  }
  return null
}

function styleDeclarations(style: ThemePartStyle): string[] {
  const declarations: string[] = []
  for (const property of PART_STYLE_PROPERTIES) {
    const value = style[property.name]
    if (value === undefined) {
      continue
    }
    const declaration = styleValue(property, value)
    if (declaration !== null) {
      declarations.push(declaration)
    }
  }
  const width = style['border-width']
  if (typeof width === 'number' && width > 0 && style['border-style'] === undefined) {
    declarations.push('border-style: solid;')
  }
  return declarations
}

function tokenVars(
  base: ThemeBase,
  colors: Record<string, string>,
  metrics: Record<string, ThemeMetricValue>,
  dark: boolean,
  globalExplicit: Set<string>,
  globalColors: Record<string, string>
): Record<string, string> {
  const vars = deriveFromBase(base)
  const scopedMetrics: Record<string, ThemeMetricValue> = { ...metrics }
  applyConcentricAvatar(scopedMetrics)
  Object.assign(vars, colors)
  Object.assign(vars, metricsToVars(scopedMetrics))
  applyPrimaryButtonVars(vars, globalColors, dark, globalExplicit)
  applyLoadingBarVars(vars, globalColors, dark, globalExplicit)
  applySelectionTextVars(vars, new Set(Object.keys(colors)))
  propagateDerivedVars(vars, dark, globalExplicit)
  return vars
}

function block(selector: string, vars: Record<string, string>, declarations: string[]): string[] {
  const lines: string[] = [`${selector} {`]
  for (const [name, value] of Object.entries(vars)) {
    lines.push(`  --${name}: ${value};`)
  }
  for (const declaration of declarations) {
    lines.push(`  ${declaration}`)
  }
  lines.push('}')
  return lines
}

function partBlocks(
  name: ThemePartName,
  top: ThemePartConfig | undefined,
  mode: ThemePartConfig | undefined,
  dark: boolean,
  globalExplicit: Set<string>,
  globalColors: Record<string, string>
): string[] {
  const { part, states } = mergePart(top, mode)
  const lines: string[] = []
  const baseVars = tokenVars(part.base, part.colors, part.metrics, dark, globalExplicit, globalColors)
  const baseDeclarations = styleDeclarations(part.style)
  if (Object.keys(baseVars).length > 0 || baseDeclarations.length > 0) {
    lines.push(...block(`:root [data-part='${name}']`, baseVars, baseDeclarations))
  }
  for (const state of PART_STATE_ORDER) {
    const override = states[state]
    if (!override) {
      continue
    }
    const stateVars = tokenVars({}, override.colors, override.metrics, dark, globalExplicit, globalColors)
    const stateDeclarations = styleDeclarations(override.style)
    if (Object.keys(stateVars).length === 0 && stateDeclarations.length === 0) {
      continue
    }
    lines.push(...block(`:root [data-part='${name}']${stateSelectorSuffix(state)}`, stateVars, stateDeclarations))
  }
  return lines
}

export function partCssForTheme(theme: ParsedTheme, dark: boolean): string {
  if (theme.id === SYSTEM_THEME_ID || theme.status === 'error') {
    return ''
  }
  const variant = dark ? theme.variants.dark : theme.variants.light
  const globalExplicit = explicitTokens(theme, variant)
  const globalColors = colorVarsForTheme(theme, variant)
  const lines: string[] = []
  for (const name of PART_NAMES) {
    const top = theme.parts[name]
    const mode = variant ? variant.parts[name] : undefined
    if (!top && !mode) {
      continue
    }
    lines.push(...partBlocks(name, top, mode, dark, globalExplicit, globalColors))
  }
  return lines.join('\n')
}
