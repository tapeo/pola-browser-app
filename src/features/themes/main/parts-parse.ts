import { isSafeCssValue } from './color'
import { PART_STYLE_PROPERTIES, allowedStatesForPart, findPartStyleProperty, isThemePartName } from './part-registry'
import type { PartStyleProperty, ThemePartName, ThemePartStateKey } from './part-registry'
import { isRecord, parseBase, parseColorValue, parseColors, parseMetrics } from './parse-values'
import type { ThemeBase, ThemeMetricValue } from './parse-values'
import {
  PADDING_MAX_PX,
  isCornerShapeValue,
  isFontWeightValue,
  isStepMultiple,
  parsePaddingString,
  parseRadiusString
} from './token-format'

export type ThemePartStyle = Record<string, string | number>

export interface ThemePartStateOverride {
  colors: Record<string, string>
  metrics: Record<string, ThemeMetricValue>
  style: ThemePartStyle
}

export interface ThemePartConfig {
  base: ThemeBase
  colors: Record<string, string>
  metrics: Record<string, ThemeMetricValue>
  style: ThemePartStyle
  states: Partial<Record<ThemePartStateKey, ThemePartStateOverride>>
}

export type ThemeParts = Partial<Record<ThemePartName, ThemePartConfig>>

function parseNumericValue(property: PartStyleProperty, value: unknown, path: string, issues: string[]): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    issues.push(`${path} must be a number`)
    return null
  }
  if (property.kind === 'font-weight' && !isFontWeightValue(value)) {
    issues.push(`${path} must be a whole number between 100 and 900`)
    return null
  }
  if (property.min !== undefined && property.max !== undefined && (value < property.min || value > property.max)) {
    issues.push(`${path} must be between ${property.min} and ${property.max}`)
    return null
  }
  if (property.step !== undefined && !isStepMultiple(value, property.step)) {
    issues.push(`${path} must be a multiple of ${property.step}`)
    return null
  }
  return value
}

function parsePaddingValue(value: unknown, path: string, issues: string[]): number | string | null {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0 || value > PADDING_MAX_PX) {
      issues.push(`${path} must be between 0 and ${PADDING_MAX_PX}`)
      return null
    }
    return value
  }
  if (typeof value !== 'string') {
    issues.push(`${path} must be a number or a padding string`)
    return null
  }
  const padding = parsePaddingString(value)
  if (padding === null) {
    issues.push(`${path} is not a valid padding`)
    return null
  }
  return padding
}

function parseRadiusValue(value: unknown, path: string, issues: string[]): string | number | null {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0 || value > 999) {
      issues.push(`${path} must be between 0 and 999`)
      return null
    }
    return value
  }
  if (typeof value !== 'string') {
    issues.push(`${path} is not a valid radius`)
    return null
  }
  const radius = parseRadiusString(value)
  if (radius === null) {
    issues.push(`${path} is not a valid radius`)
    return null
  }
  return radius
}

function parseStyleValue(property: PartStyleProperty, value: unknown, path: string, issues: string[]): string | number | null {
  if (property.kind === 'background') {
    return parseColorValue(value, true, path, issues)
  }
  if (property.kind === 'color') {
    return parseColorValue(value, false, path, issues)
  }
  if (property.kind === 'shadow') {
    if (typeof value !== 'string' || !isSafeCssValue(value)) {
      issues.push(`${path} is not a valid shadow`)
      return null
    }
    return value.trim()
  }
  if (property.kind === 'length' || property.kind === 'number' || property.kind === 'font-weight') {
    return parseNumericValue(property, value, path, issues)
  }
  if (property.kind === 'padding') {
    return parsePaddingValue(value, path, issues)
  }
  if (property.kind === 'radius') {
    return parseRadiusValue(value, path, issues)
  }
  if (property.kind === 'corner-shape') {
    if (typeof value !== 'string' || !isCornerShapeValue(value)) {
      issues.push(`${path} is not a valid corner shape`)
      return null
    }
    return value.trim()
  }
  if (property.kind === 'font') {
    if (typeof value !== 'string' || !isSafeCssValue(value)) {
      issues.push(`${path} must be a safe font family`)
      return null
    }
    return value.trim()
  }
  if (property.kind === 'keyword') {
    const options = property.options ?? []
    if (typeof value !== 'string' || !options.includes(value.trim())) {
      issues.push(`${path} must be one of ${options.join(', ')}`)
      return null
    }
    return value.trim()
  }
  issues.push(`${path} is not a supported style property`)
  return null
}

export function parsePartStyle(raw: unknown, path: string, issues: string[]): ThemePartStyle {
  const style: ThemePartStyle = {}
  if (raw === undefined) {
    return style
  }
  if (!isRecord(raw)) {
    issues.push(`${path} must be an object`)
    return style
  }
  for (const [key, value] of Object.entries(raw)) {
    const property = findPartStyleProperty(key)
    if (!property) {
      issues.push(`unknown part style property "${path}.${key}"`)
      continue
    }
    const parsed = parseStyleValue(property, value, `${path}.${key}`, issues)
    if (parsed !== null) {
      style[key] = parsed
    }
  }
  return style
}

function parseStateOverride(raw: unknown, path: string, issues: string[]): ThemePartStateOverride {
  let colors: Record<string, string> = {}
  let metrics: Record<string, ThemeMetricValue> = {}
  let style: ThemePartStyle = {}
  if (!isRecord(raw)) {
    issues.push(`${path} must be an object`)
    return { colors, metrics, style }
  }
  for (const [key, value] of Object.entries(raw)) {
    if (key === 'colors') {
      colors = parseColors(value, `${path}.colors`, issues)
      continue
    }
    if (key === 'metrics') {
      metrics = parseMetrics(value, `${path}.metrics`, issues)
      continue
    }
    if (key === 'style') {
      style = parsePartStyle(value, `${path}.style`, issues)
      continue
    }
    issues.push(`unknown key "${path}.${key}"`)
  }
  return { colors, metrics, style }
}

function parsePartStates(raw: unknown, partName: ThemePartName, path: string, issues: string[]): Partial<Record<ThemePartStateKey, ThemePartStateOverride>> {
  const states: Partial<Record<ThemePartStateKey, ThemePartStateOverride>> = {}
  if (raw === undefined) {
    return states
  }
  if (!isRecord(raw)) {
    issues.push(`${path} must be an object`)
    return states
  }
  const allowed = allowedStatesForPart(partName)
  for (const [key, value] of Object.entries(raw)) {
    if (!allowed.includes(key as ThemePartStateKey)) {
      issues.push(`${path}.${key} is not supported on part "${partName}"`)
      continue
    }
    states[key as ThemePartStateKey] = parseStateOverride(value, `${path}.${key}`, issues)
  }
  return states
}

function parsePart(raw: unknown, partName: ThemePartName, path: string, issues: string[]): ThemePartConfig {
  let base: ThemeBase = {}
  let colors: Record<string, string> = {}
  let metrics: Record<string, ThemeMetricValue> = {}
  let style: ThemePartStyle = {}
  let states: Partial<Record<ThemePartStateKey, ThemePartStateOverride>> = {}
  if (!isRecord(raw)) {
    issues.push(`${path} must be an object`)
    return { base, colors, metrics, style, states }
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
    if (key === 'style') {
      style = parsePartStyle(value, `${path}.style`, issues)
      continue
    }
    if (key === 'states') {
      states = parsePartStates(value, partName, `${path}.states`, issues)
      continue
    }
    issues.push(`unknown key "${path}.${key}"`)
  }
  return { base, colors, metrics, style, states }
}

export function parseParts(raw: unknown, path: string, issues: string[]): ThemeParts {
  const parts: ThemeParts = {}
  if (raw === undefined) {
    return parts
  }
  if (!isRecord(raw)) {
    issues.push(`${path} must be an object`)
    return parts
  }
  for (const [key, value] of Object.entries(raw)) {
    if (!isThemePartName(key)) {
      issues.push(`unknown part "${path}.${key}"`)
      continue
    }
    parts[key] = parsePart(value, key, `${path}.${key}`, issues)
  }
  return parts
}

export function partStylePropertyNames(): string[] {
  return PART_STYLE_PROPERTIES.map((property) => property.name)
}
