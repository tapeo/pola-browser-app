import { BLUEPRINT_RAW } from './builtin/blueprint'
import { DOSSIER_RAW } from './builtin/dossier'
import { DUSK_RAW } from './builtin/dusk'
import { FJORD_RAW } from './builtin/fjord'
import { GALLERY_RAW } from './builtin/gallery'
import { GRAPHITE_RAW } from './builtin/graphite'
import { HAZE_RAW } from './builtin/haze'
import { HIGH_CONTRAST_RAW } from './builtin/high-contrast'
import { PAPER_RAW } from './builtin/paper'
import { PLUM_RAW } from './builtin/plum'
import { RISOGRAPH_RAW } from './builtin/risograph'
import { TERMINAL_PAPER_RAW } from './builtin/terminal-paper'
import { DEFAULT_SIDEBAR_ORDER, createDefaultThemeLayoutValues } from '@/shared/common/themeLayout'

import { splitCssLines } from './css'
import type { ParsedTheme, ThemeMetricValue, ThemePartConfig, ThemePartStyle, ThemeParts } from './parse'
import { parseThemeObject } from './parse'
import { PART_STATE_ORDER, SYSTEM_THEME_ID } from './tokens'
import type { ThemePartStateKey } from './tokens'

const BUILTIN_SOURCES: [string, Record<string, unknown>][] = [
  ['haze', HAZE_RAW],
  ['dusk', DUSK_RAW],
  ['fjord', FJORD_RAW],
  ['gallery', GALLERY_RAW],
  ['paper', PAPER_RAW],
  ['terminal-paper', TERMINAL_PAPER_RAW],
  ['high-contrast', HIGH_CONTRAST_RAW],
  ['graphite', GRAPHITE_RAW],
  ['plum', PLUM_RAW],
  ['dossier', DOSSIER_RAW],
  ['blueprint', BLUEPRINT_RAW],
  ['risograph', RISOGRAPH_RAW]
]

const BUILTIN_THEMES: ParsedTheme[] = BUILTIN_SOURCES.map(([id, raw]) => parseThemeObject(id, raw, 'builtin'))

export const SYSTEM_THEME: ParsedTheme = {
  id: SYSTEM_THEME_ID,
  name: 'System',
  appearance: 'system',
  vibrancy: true,
  material: 'sidebar',
  base: {},
  colors: {},
  variants: {},
  metrics: {},
  regions: {},
  parts: {},
  icons: {},
  layout: { ...createDefaultThemeLayoutValues(), sidebarPosition: 'left', density: 'comfortable' },
  css: '',
  status: 'ok',
  issues: []
}

export function getBuiltinThemes(): ParsedTheme[] {
  return [...BUILTIN_THEMES]
}

export function buildTemplate(name: string): ParsedTheme {
  const metrics: Record<string, ThemeMetricValue> = { 'radius-md': 10 }
  const darkVariant = { base: {}, colors: { 'chrome-bg': '#0f241d80' }, metrics: {}, regions: {}, parts: {} }
  return {
    id: 'my-theme',
    name,
    appearance: 'system',
    vibrancy: true,
    material: 'sidebar',
    base: { accent: '#2fb38a' },
    colors: {},
    variants: { dark: darkVariant },
    metrics,
    regions: {},
    parts: {},
    icons: {},
    layout: { ...createDefaultThemeLayoutValues(), sidebarPosition: 'left', density: 'comfortable' },
    css: '',
    status: 'ok',
    issues: []
  }
}

function serializeRegions(regions: ParsedTheme['regions']): Record<string, unknown> {
  const output: Record<string, unknown> = {}
  for (const [name, region] of Object.entries(regions)) {
    if (!region) {
      continue
    }
    const entry: Record<string, unknown> = {}
    if (Object.keys(region.base).length > 0) {
      entry.base = { ...region.base }
    }
    if (Object.keys(region.colors).length > 0) {
      entry.colors = { ...region.colors }
    }
    if (Object.keys(region.metrics).length > 0) {
      entry.metrics = { ...region.metrics }
    }
    output[name] = entry
  }
  return output
}

function serializeStyle(style: ThemePartStyle): Record<string, unknown> | null {
  if (Object.keys(style).length === 0) {
    return null
  }
  return { ...style }
}

function serializePartStates(config: ThemePartConfig): Record<string, unknown> | null {
  const states: Record<string, unknown> = {}
  for (const state of PART_STATE_ORDER) {
    const override = config.states[state as ThemePartStateKey]
    if (!override) {
      continue
    }
    const entry: Record<string, unknown> = {}
    if (Object.keys(override.colors).length > 0) {
      entry.colors = { ...override.colors }
    }
    if (Object.keys(override.metrics).length > 0) {
      entry.metrics = { ...override.metrics }
    }
    const style = serializeStyle(override.style)
    if (style !== null) {
      entry.style = style
    }
    if (Object.keys(entry).length > 0) {
      states[state] = entry
    }
  }
  if (Object.keys(states).length === 0) {
    return null
  }
  return states
}

function serializeParts(parts: ThemeParts): Record<string, unknown> {
  const output: Record<string, unknown> = {}
  for (const [name, config] of Object.entries(parts)) {
    if (!config) {
      continue
    }
    const entry: Record<string, unknown> = {}
    if (Object.keys(config.base).length > 0) {
      entry.base = { ...config.base }
    }
    if (Object.keys(config.colors).length > 0) {
      entry.colors = { ...config.colors }
    }
    if (Object.keys(config.metrics).length > 0) {
      entry.metrics = { ...config.metrics }
    }
    const style = serializeStyle(config.style)
    if (style !== null) {
      entry.style = style
    }
    const states = serializePartStates(config)
    if (states !== null) {
      entry.states = states
    }
    if (Object.keys(entry).length > 0) {
      output[name] = entry
    }
  }
  return output
}

function serializeLayout(theme: ParsedTheme): Record<string, unknown> | null {
  const layout: Record<string, unknown> = {}
  if (theme.layout.sidebarPosition !== 'left') {
    layout['sidebar-position'] = theme.layout.sidebarPosition
  }
  if (theme.layout.density !== 'comfortable') {
    layout.density = theme.layout.density
  }
  const defaultOrder = DEFAULT_SIDEBAR_ORDER.join(',')
  if (theme.layout.sidebarOrder.join(',') !== defaultOrder) {
    layout['sidebar-order'] = [...theme.layout.sidebarOrder]
  }
  if (theme.layout.hiddenParts.length > 0) {
    layout['hidden-parts'] = [...theme.layout.hiddenParts]
  }
  if (Object.keys(layout).length === 0) {
    return null
  }
  return layout
}

export function serializeTheme(theme: ParsedTheme): string {
  const output: Record<string, unknown> = {
    $schema: './theme.schema.json',
    version: 1,
    name: theme.name,
    appearance: theme.appearance
  }
  if (!theme.vibrancy) {
    output.vibrancy = false
  }
  if (theme.material !== 'sidebar') {
    output.material = theme.material
  }
  if (Object.keys(theme.base).length > 0) {
    output.base = { ...theme.base }
  }
  if (Object.keys(theme.colors).length > 0) {
    output.colors = { ...theme.colors }
  }
  const variants: Record<string, unknown> = {}
  const modes: ('light' | 'dark')[] = ['light', 'dark']
  for (const mode of modes) {
    const variant = theme.variants[mode]
    if (!variant) {
      continue
    }
    const entry: Record<string, unknown> = {}
    if (Object.keys(variant.base).length > 0) {
      entry.base = { ...variant.base }
    }
    if (Object.keys(variant.colors).length > 0) {
      entry.colors = { ...variant.colors }
    }
    if (Object.keys(variant.metrics).length > 0) {
      entry.metrics = { ...variant.metrics }
    }
    if (Object.keys(variant.regions).length > 0) {
      entry.regions = serializeRegions(variant.regions)
    }
    const variantParts = serializeParts(variant.parts)
    if (Object.keys(variantParts).length > 0) {
      entry.parts = variantParts
    }
    variants[mode] = entry
  }
  if (Object.keys(variants).length > 0) {
    output.variants = variants
  }
  if (Object.keys(theme.metrics).length > 0) {
    output.metrics = { ...theme.metrics }
  }
  if (Object.keys(theme.regions).length > 0) {
    output.regions = serializeRegions(theme.regions)
  }
  const parts = serializeParts(theme.parts)
  if (Object.keys(parts).length > 0) {
    output.parts = parts
  }
  if (Object.keys(theme.icons).length > 0) {
    output.icons = { ...theme.icons }
  }
  const layout = serializeLayout(theme)
  if (layout !== null) {
    output.layout = layout
  }
  if (theme.css.trim() !== '') {
    output.css = splitCssLines(theme.css)
  }
  return `${JSON.stringify(output, null, 2)}\n`
}
