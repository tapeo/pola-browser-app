import { mainLocale } from '@/shared/main/i18n'
import { translate } from '@/shared/common/i18n'
import type { ThemeAppearance, ThemeStatus } from '@/shared/common/types'
import { DEFAULT_ICONS, ICON_CHOICES, ICON_KEYS } from '@/shared/common/icons'
import { createDefaultThemeLayoutValues } from '@/shared/common/themeLayout'

import { sanitizeThemeCss } from './css'
import { isRecord, parseBase, parseColors, parseMetrics } from './parse-values'
import type { ThemeBase, ThemeMetricValue } from './parse-values'
import { parseLayout } from './parse-layout'
import type { ThemeLayout } from './parse-layout'
import { parseParts } from './parts-parse'
import type { ThemeParts } from './parts-parse'
import { MAX_FILE_BYTES, REGION_NAMES, RESERVED_IDS, THEME_ID_PATTERN, WINDOW_MATERIALS } from './tokens'
import type { ThemeRegionName, ThemeWindowMaterial } from './tokens'

export { isGradientValue, isDataImageValue } from './parse-values'
export type { ThemeBase, ThemeMetricValue } from './parse-values'
export type { ThemePartStyle, ThemePartStateOverride, ThemePartConfig, ThemeParts } from './parts-parse'
export type { ThemeLayout } from './parse-layout'

export interface ThemeVariant {
  base: ThemeBase
  colors: Record<string, string>
  metrics: Record<string, ThemeMetricValue>
  regions: ThemeRegions
  parts: ThemeParts
}

export interface ThemeVariants {
  light?: ThemeVariant
  dark?: ThemeVariant
}

export interface ThemeRegion {
  base: ThemeBase
  colors: Record<string, string>
  metrics: Record<string, ThemeMetricValue>
}

export type ThemeRegions = Partial<Record<ThemeRegionName, ThemeRegion>>

export interface ParsedTheme {
  id: string
  name: string
  appearance: ThemeAppearance
  vibrancy: boolean
  material: ThemeWindowMaterial
  base: ThemeBase
  colors: Record<string, string>
  variants: ThemeVariants
  metrics: Record<string, ThemeMetricValue>
  regions: ThemeRegions
  parts: ThemeParts
  icons: Record<string, string>
  layout: ThemeLayout
  css: string
  status: ThemeStatus
  issues: string[]
}

export type ThemeOrigin = 'builtin' | 'user'

const TOP_LEVEL_KEYS = [
  '$schema',
  'version',
  'name',
  'appearance',
  'vibrancy',
  'material',
  'base',
  'colors',
  'variants',
  'metrics',
  'regions',
  'parts',
  'icons',
  'layout',
  'css'
]

function tr(key: string, params?: Record<string, string | number>): string {
  return translate(mainLocale(), key, params)
}

function validateId(id: string, origin: ThemeOrigin): string | null {
  if (!THEME_ID_PATTERN.test(id)) {
    return tr('theme id must use lowercase letters, digits and hyphens')
  }
  if (origin === 'user' && RESERVED_IDS.includes(id)) {
    return tr('theme id "{id}" is reserved', { id })
  }
  return null
}

export function createErrorTheme(id: string, name: string, message: string): ParsedTheme {
  return {
    id,
    name,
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
    status: 'error',
    issues: [message]
  }
}

function parseRegion(raw: unknown, path: string, issues: string[]): ThemeRegion {
  let base: ThemeBase = {}
  let colors: Record<string, string> = {}
  let metrics: Record<string, ThemeMetricValue> = {}
  if (!isRecord(raw)) {
    issues.push(tr('{path} must be an object', { path }))
    return { base, colors, metrics }
  }
  for (const [key, value] of Object.entries(raw)) {
    if (key === 'base') {
      base = parseBase(value, `${path}.base`, issues)
      continue
    }
    if (key === 'colors') {
      colors = parseColors(value, `${path}.colors`, issues)
      continue
    }
    if (key === 'metrics') {
      metrics = parseMetrics(value, `${path}.metrics`, issues)
      continue
    }
    issues.push(tr('unknown key "{key}"', { key: `${path}.${key}` }))
  }
  return { base, colors, metrics }
}

export function parseRegions(raw: unknown, path: string, issues: string[]): ThemeRegions {
  const regions: ThemeRegions = {}
  if (raw === undefined) {
    return regions
  }
  if (!isRecord(raw)) {
    issues.push(tr('{path} must be an object', { path }))
    return regions
  }
  for (const [key, value] of Object.entries(raw)) {
    if (!(REGION_NAMES as readonly string[]).includes(key)) {
      issues.push(tr('unknown region "{key}"', { key: `${path}.${key}` }))
      continue
    }
    regions[key as ThemeRegionName] = parseRegion(value, `${path}.${key}`, issues)
  }
  return regions
}

function parseVariant(raw: unknown, path: string, issues: string[]): ThemeVariant {
  let base: ThemeBase = {}
  let colors: Record<string, string> = {}
  let metrics: Record<string, ThemeMetricValue> = {}
  let regions: ThemeRegions = {}
  let parts: ThemeParts = {}
  if (!isRecord(raw)) {
    issues.push(tr('{path} must be an object', { path }))
    return { base, colors, metrics, regions, parts }
  }
  for (const [key, value] of Object.entries(raw)) {
    if (key === 'base') {
      base = parseBase(value, `${path}.base`, issues)
      continue
    }
    if (key === 'colors') {
      colors = parseColors(value, `${path}.colors`, issues)
      continue
    }
    if (key === 'metrics') {
      metrics = parseMetrics(value, `${path}.metrics`, issues)
      continue
    }
    if (key === 'regions') {
      regions = parseRegions(value, `${path}.regions`, issues)
      continue
    }
    if (key === 'parts') {
      parts = parseParts(value, `${path}.parts`, issues)
      continue
    }
    issues.push(tr('unknown key "{key}"', { key: `${path}.${key}` }))
  }
  return { base, colors, metrics, regions, parts }
}

function parseIcons(raw: unknown, issues: string[]): Record<string, string> {
  const icons: Record<string, string> = {}
  if (raw === undefined) {
    return icons
  }
  if (!isRecord(raw)) {
    issues.push(tr('icons must be an object'))
    return icons
  }
  for (const [key, value] of Object.entries(raw)) {
    if (!(ICON_KEYS as readonly string[]).includes(key)) {
      issues.push(tr('unknown icon "{key}"', { key: `icons.${key}` }))
      continue
    }
    if (typeof value !== 'string') {
      issues.push(tr('{key} must be an icon name', { key: `icons.${key}` }))
      continue
    }
    const trimmed = value.trim().toLowerCase()
    if (!ICON_CHOICES.includes(trimmed)) {
      issues.push(tr('{key} is not an available icon', { key: `icons.${key}` }))
      continue
    }
    if (trimmed !== DEFAULT_ICONS[key as keyof typeof DEFAULT_ICONS]) {
      icons[key] = trimmed
    }
  }
  return icons
}

function parseMaterial(raw: unknown, issues: string[]): ThemeWindowMaterial {
  if (raw === undefined) {
    return 'sidebar'
  }
  if (typeof raw !== 'string' || !(WINDOW_MATERIALS as readonly string[]).includes(raw)) {
    issues.push(tr('material must be one of {values}', { values: WINDOW_MATERIALS.join(', ') }))
    return 'sidebar'
  }
  return raw as ThemeWindowMaterial
}

function parseVariants(raw: unknown, issues: string[]): ThemeVariants {
  const variants: ThemeVariants = {}
  if (raw === undefined) {
    return variants
  }
  if (!isRecord(raw)) {
    issues.push(tr('variants must be an object'))
    return variants
  }
  for (const [key, value] of Object.entries(raw)) {
    if (key !== 'light' && key !== 'dark') {
      issues.push(tr('unknown variant "{key}"', { key }))
      continue
    }
    const variant = parseVariant(value, `variants.${key}`, issues)
    if (key === 'light') {
      variants.light = variant
    } else {
      variants.dark = variant
    }
  }
  return variants
}

export function parseThemeObject(id: string, raw: unknown, origin: ThemeOrigin): ParsedTheme {
  const idIssue = validateId(id, origin)
  if (idIssue !== null) {
    return createErrorTheme(id, id, idIssue)
  }
  if (!isRecord(raw)) {
    return createErrorTheme(id, id, tr('theme root must be an object'))
  }
  if (raw.version !== 1) {
    return createErrorTheme(id, id, tr('version must be 1'))
  }
  if (raw.name !== undefined && typeof raw.name !== 'string') {
    return createErrorTheme(id, id, tr('name must be a string'))
  }
  let name = id
  if (typeof raw.name === 'string') {
    const trimmedName = raw.name.trim()
    if (trimmedName) {
      name = trimmedName
    }
  }
  const issues: string[] = []
  for (const key of Object.keys(raw)) {
    if (!TOP_LEVEL_KEYS.includes(key)) {
      issues.push(tr('unknown key "{key}"', { key }))
    }
  }
  let appearance: ThemeAppearance = 'system'
  if (raw.appearance !== undefined) {
    if (raw.appearance === 'system' || raw.appearance === 'light' || raw.appearance === 'dark') {
      appearance = raw.appearance
    } else {
      issues.push(tr('appearance must be "system", "light" or "dark"'))
    }
  }
  let vibrancy = true
  if (raw.vibrancy !== undefined) {
    if (typeof raw.vibrancy === 'boolean') {
      vibrancy = raw.vibrancy
    } else {
      issues.push(tr('vibrancy must be true or false'))
    }
  }
  const base = parseBase(raw.base, 'base', issues)
  const colors = parseColors(raw.colors, 'colors', issues)
  const variants = parseVariants(raw.variants, issues)
  const metrics = parseMetrics(raw.metrics, 'metrics', issues)
  const regions = parseRegions(raw.regions, 'regions', issues)
  const parts = parseParts(raw.parts, 'parts', issues)
  const icons = parseIcons(raw.icons, issues)
  const material = parseMaterial(raw.material, issues)
  const layout = parseLayout(raw.layout, issues)
  let css = ''
  if (raw.css !== undefined) {
    let cssText: string | null = null
    let cssIssue: string | null = null
    if (typeof raw.css === 'string') {
      cssText = raw.css
    } else if (Array.isArray(raw.css)) {
      const items: string[] = []
      for (let index = 0; index < raw.css.length; index += 1) {
        const item = raw.css[index]
        if (typeof item !== 'string') {
          cssIssue = tr('css[{index}] must be a string', { index })
          break
        }
        items.push(item)
      }
      if (cssIssue === null) {
        cssText = items.join('\n')
      }
    } else {
      cssIssue = tr('css must be a string or an array of strings')
    }
    if (cssIssue !== null) {
      issues.push(cssIssue)
    } else if (cssText !== null) {
      const sanitized = sanitizeThemeCss(cssText)
      if (sanitized.issue !== null) {
        issues.push(sanitized.issue)
      } else {
        css = sanitized.css
      }
    }
  }
  let status: ThemeStatus = 'ok'
  if (issues.length > 0) {
    status = 'warning'
  }
  return {
    id,
    name,
    appearance,
    vibrancy,
    material,
    base,
    colors,
    variants,
    metrics,
    regions,
    parts,
    icons,
    layout,
    css,
    status,
    issues
  }
}

export function parseThemeFile(fileName: string, text: string): ParsedTheme {
  let id = fileName
  if (fileName.endsWith('.json')) {
    id = fileName.slice(0, -5)
  }
  const idIssue = validateId(id, 'user')
  if (idIssue !== null) {
    return createErrorTheme(id, id, idIssue)
  }
  if (Buffer.byteLength(text, 'utf8') > MAX_FILE_BYTES) {
    return createErrorTheme(id, id, tr('file is larger than 256 KiB'))
  }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return createErrorTheme(id, id, tr('JSON is not valid'))
  }
  return parseThemeObject(id, raw, 'user')
}
