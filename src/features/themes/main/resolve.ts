import type { ThemeSlot, WindowMaterial } from '@/shared/common/types'
import { DEFAULT_ICONS } from '@/shared/common/icons'

import { createDefaultThemeLayoutValues } from '@/shared/common/themeLayout'

import { applyPrimaryButtonVars } from './button-vars'
import { applyLoadingBarVars } from './loading-bar-vars'
import { parseColor, toOpaqueHex } from '@/shared/common/color'
import { partCssForTheme } from './parts-resolve'
import type { ParsedTheme, ThemeBase, ThemeLayout, ThemeMetricValue, ThemeVariant } from './parse'
import { applySelectionTextVars, colorVarsForTheme, metricsToVars, deriveFromBase, explicitTokens, mergedMetrics, propagateDerivedVars } from './resolve-vars'
import { REGION_NAMES, SYSTEM_THEME_ID, findColorToken, tokenDefault } from './tokens'
import type { ThemeRegionName } from './tokens'

export { deriveFromBase } from './resolve-vars'

export interface ResolvedTheme {
  vars: Record<string, string>
  css: string
  material: WindowMaterial
  icons: Record<string, string>
  layout: ThemeLayout
  issues: string[]
}

const SYSTEM_SWATCH_TOKENS = ['window-bg', 'text-bg', 'accent', 'label']
const TRANSPARENT_MATERIAL: WindowMaterial = { vibrancy: true, material: 'sidebar', backgroundColor: '#00000000' }

function regionVars(
  theme: ParsedTheme,
  variant: ThemeVariant | undefined,
  name: ThemeRegionName,
  dark: boolean,
  globalExplicit: Set<string>,
  globalColors: Record<string, string>
): Record<string, string> {
  const top = theme.regions[name]
  const mode = variant ? variant.regions[name] : undefined
  if (!top && !mode) {
    return {}
  }
  const merged: { base: ThemeBase; colors: Record<string, string>; metrics: Record<string, ThemeMetricValue> } = {
    base: {},
    colors: {},
    metrics: {}
  }
  const layers = [top, mode]
  for (const layer of layers) {
    if (!layer) {
      continue
    }
    Object.assign(merged.base, layer.base)
    Object.assign(merged.colors, layer.colors)
    Object.assign(merged.metrics, layer.metrics)
  }
  const vars = deriveFromBase(merged.base)
  Object.assign(vars, merged.colors)
  Object.assign(vars, metricsToVars(merged.metrics))
  applyPrimaryButtonVars(vars, globalColors, dark, globalExplicit)
  applyLoadingBarVars(vars, globalColors, dark, globalExplicit)
  applySelectionTextVars(vars, new Set(Object.keys(merged.colors)))
  propagateDerivedVars(vars, dark, globalExplicit)
  return vars
}

export function regionVarsForTheme(theme: ParsedTheme, dark: boolean): Record<ThemeRegionName, Record<string, string>> {
  const result: Partial<Record<ThemeRegionName, Record<string, string>>> = {}
  const variant = dark ? theme.variants.dark : theme.variants.light
  const globalExplicit = explicitTokens(theme, variant)
  const globalColors = colorVarsForTheme(theme, variant)
  for (const name of REGION_NAMES) {
    const vars = regionVars(theme, variant, name, dark, globalExplicit, globalColors)
    if (Object.keys(vars).length > 0) {
      result[name] = vars
    }
  }
  return result as Record<ThemeRegionName, Record<string, string>>
}

function regionDeclaration(name: string, value: string): string {
  return `  --${name}: ${value};`
}

export function regionCssForTheme(theme: ParsedTheme, dark: boolean): string {
  if (theme.id === SYSTEM_THEME_ID || theme.status === 'error') {
    return ''
  }
  const regions = regionVarsForTheme(theme, dark)
  const lines: string[] = []
  for (const name of REGION_NAMES) {
    const vars = regions[name]
    if (!vars) {
      continue
    }
    lines.push(`:root [data-region='${name}'] {`)
    for (const [key, value] of Object.entries(vars)) {
      lines.push(regionDeclaration(key, value))
    }
    lines.push('}')
  }
  return lines.join('\n')
}

export function supportsSlot(theme: ParsedTheme, slot: ThemeSlot): boolean {
  if (theme.id === SYSTEM_THEME_ID || theme.status === 'error') {
    return true
  }
  if (theme.appearance === 'system') {
    return true
  }
  if (theme.appearance === slot) {
    return true
  }
  return theme.variants[slot] !== undefined
}

export function supportedSlots(theme: ParsedTheme): ThemeSlot[] {
  const slots: ThemeSlot[] = []
  if (supportsSlot(theme, 'light')) {
    slots.push('light')
  }
  if (supportsSlot(theme, 'dark')) {
    slots.push('dark')
  }
  return slots
}

export function resolveTheme(theme: ParsedTheme, dark: boolean, options: { customCss?: boolean } = {}): ResolvedTheme {
  const issues: string[] = []
  const defaultIcons: Record<string, string> = { ...DEFAULT_ICONS }
  const defaultLayout: ThemeLayout = { ...createDefaultThemeLayoutValues(), sidebarPosition: 'left', density: 'comfortable' }
  if (theme.id === SYSTEM_THEME_ID) {
    const vars: Record<string, string> = {}
    if (dark) {
      vars['button-bg'] = '#4a4a4a'
      vars['switch-knob-bg'] = '#ffffff'
    }
    return {
      vars,
      css: '',
      material: { ...TRANSPARENT_MATERIAL },
      icons: defaultIcons,
      layout: defaultLayout,
      issues
    }
  }
  if (theme.status === 'error') {
    return {
      vars: {},
      css: '',
      material: { ...TRANSPARENT_MATERIAL },
      icons: defaultIcons,
      layout: defaultLayout,
      issues
    }
  }
  let variant: ThemeVariant | undefined = undefined
  if (dark) {
    variant = theme.variants.dark
  } else {
    variant = theme.variants.light
  }
  const explicit = explicitTokens(theme, variant)
  const vars = colorVarsForTheme(theme, variant)
  applyPrimaryButtonVars(vars, {}, dark, explicit)
  applyLoadingBarVars(vars, {}, dark, explicit)
  applySelectionTextVars(vars, explicit)
  Object.assign(vars, metricsToVars(mergedMetrics(theme, variant)))
  const regionCss = regionCssForTheme(theme, dark)
  const partCss = partCssForTheme(theme, dark)
  let css = ''
  if (options.customCss !== false) {
    css = theme.css
  }
  for (const extra of [regionCss, partCss]) {
    if (!extra) {
      continue
    }
    if (css && !css.endsWith('\n')) {
      css += '\n'
    }
    css += `${extra}\n`
  }
  const icons: Record<string, string> = { ...DEFAULT_ICONS, ...theme.icons }
  let material: WindowMaterial = { vibrancy: true, material: theme.material, backgroundColor: '#00000000' }
  if (!theme.vibrancy) {
    if (vars['chrome-bg'] === undefined && vars['window-bg'] !== undefined) {
      vars['chrome-bg'] = vars['window-bg']
    }
    const candidate = vars['chrome-bg']
    let opaque: string | null = null
    if (candidate !== undefined) {
      const parsed = parseColor(candidate)
      if (parsed) {
        opaque = toOpaqueHex(parsed)
      }
    }
    if (opaque !== null) {
      material = { vibrancy: false, backgroundColor: opaque }
    } else {
      issues.push('vibrancy is disabled but the theme has no opaque background, keeping vibrancy')
    }
  }
  const layout: ThemeLayout = {
    ...theme.layout,
    sidebarOrder: [...theme.layout.sidebarOrder],
    hiddenParts: [...theme.layout.hiddenParts]
  }
  return { vars, css, material, icons, layout, issues }
}

function systemSwatches(dark: boolean): string[] {
  const swatches: string[] = []
  for (const name of SYSTEM_SWATCH_TOKENS) {
    const token = findColorToken(name)
    if (token) {
      swatches.push(String(tokenDefault(token, dark)))
    }
  }
  return swatches
}

export function swatchesFor(theme: ParsedTheme, dark: boolean): string[] {
  let slot: ThemeSlot = 'light'
  if (dark) {
    slot = 'dark'
  }
  if (!supportsSlot(theme, slot)) {
    return []
  }
  if (theme.status === 'error') {
    return []
  }
  if (theme.id === SYSTEM_THEME_ID) {
    return systemSwatches(dark)
  }
  const resolved = resolveTheme(theme, dark)
  let chrome = resolved.vars['chrome-bg']
  if (chrome === undefined) {
    chrome = resolved.vars['window-bg']
  }
  const candidates = [chrome, resolved.vars['text-bg'], resolved.vars['accent'], resolved.vars['label']]
  const swatches: string[] = []
  for (const value of candidates) {
    if (value !== undefined) {
      swatches.push(value)
    }
  }
  return swatches
}
