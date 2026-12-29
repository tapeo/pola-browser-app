import { formatColor, isSafeCssValue, parseColor } from '@/shared/common/color'
import { findColorToken, findMetricToken } from './tokens'
import type { TokenDefinition } from './tokens'
import {
  isCornerShapeValue,
  isEasingValue,
  isFontWeightValue,
  isStepMultiple,
  parseRadiusString
} from './token-format'

export interface ThemeBase {
  background?: string
  foreground?: string
  accent?: string
}

export type ThemeMetricValue = number | string

const GRADIENT_PATTERN = /^(repeating-)?(linear|radial|conic)-gradient\(.*\)$/i
const DATA_IMAGE_PATTERN = /^url\(\s*(['"]?)(data:image\/[a-z0-9.+-]+(?:;[a-z0-9=+-]+)*,[a-z0-9+/=%._-]+)\1\s*\)$/i
const MAX_IMAGE_VALUE_LENGTH = 4096

export function isRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false
  }
  return true
}

export function isGradientValue(value: string): boolean {
  const trimmed = value.trim()
  if (trimmed.length > 300 || !GRADIENT_PATTERN.test(trimmed)) {
    return false
  }
  return isSafeCssValue(trimmed)
}

export function isDataImageValue(value: string): boolean {
  const trimmed = value.trim()
  if (trimmed.length > MAX_IMAGE_VALUE_LENGTH) {
    return false
  }
  return DATA_IMAGE_PATTERN.test(trimmed)
}

export function parseBase(raw: unknown, path: string, issues: string[]): ThemeBase {
  const base: ThemeBase = {}
  if (raw === undefined) {
    return base
  }
  if (!isRecord(raw)) {
    issues.push(`${path} must be an object`)
    return base
  }
  for (const [key, value] of Object.entries(raw)) {
    if (key !== 'background' && key !== 'foreground' && key !== 'accent') {
      issues.push(`unknown key "${path}.${key}"`)
      continue
    }
    if (typeof value !== 'string') {
      issues.push(`${path}.${key} is not a valid color`)
      continue
    }
    const parsed = parseColor(value)
    if (!parsed) {
      issues.push(`${path}.${key} is not a valid color`)
      continue
    }
    const formatted = formatColor(parsed)
    if (key === 'background') {
      base.background = formatted
    } else if (key === 'foreground') {
      base.foreground = formatted
    } else {
      base.accent = formatted
    }
  }
  return base
}

export function parseColorValue(value: unknown, imageAllowed: boolean, path: string, issues: string[]): string | null {
  if (typeof value !== 'string') {
    issues.push(`${path} is not a valid color`)
    return null
  }
  const parsed = parseColor(value)
  if (parsed) {
    return formatColor(parsed)
  }
  const trimmed = value.trim()
  if (isGradientValue(trimmed) || isDataImageValue(trimmed)) {
    if (imageAllowed) {
      return trimmed
    }
    issues.push(`${path} does not accept gradients or data images`)
    return null
  }
  issues.push(`${path} is not a valid color`)
  return null
}

export function parseColors(raw: unknown, path: string, issues: string[]): Record<string, string> {
  const result: Record<string, string> = {}
  if (raw === undefined) {
    return result
  }
  if (!isRecord(raw)) {
    issues.push(`${path} must be an object`)
    return result
  }
  for (const [key, value] of Object.entries(raw)) {
    const token = findColorToken(key)
    if (!token) {
      issues.push(`unknown color token "${key}"`)
      continue
    }
    if (token.kind === 'shadow') {
      if (typeof value !== 'string') {
        issues.push(`${path}.${key} is not a valid shadow`)
        continue
      }
      if (!isSafeCssValue(value)) {
        issues.push(`${path}.${key} is not a valid shadow`)
        continue
      }
      result[key] = value.trim()
      continue
    }
    const parsed = parseColorValue(value, Boolean(token.image), `${path}.${key}`, issues)
    if (parsed !== null) {
      result[key] = parsed
    }
  }
  return result
}

function parseNumericMetric(token: TokenDefinition, value: unknown, path: string, issues: string[]): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    issues.push(`${path} must be a number`)
    return null
  }
  if (token.kind === 'font-weight' && !isFontWeightValue(value)) {
    issues.push(`${path} must be a whole number between ${token.min} and ${token.max}`)
    return null
  }
  if (token.min !== undefined && token.max !== undefined && (value < token.min || value > token.max)) {
    issues.push(`${path} must be between ${token.min} and ${token.max}`)
    return null
  }
  if (token.step !== undefined && !isStepMultiple(value, token.step)) {
    issues.push(`${path} must be a multiple of ${token.step}`)
    return null
  }
  return value
}

function parseRadiusMetric(token: TokenDefinition, value: unknown, path: string, issues: string[]): string | number | null {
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
  if (token.min !== undefined && token.max !== undefined && radius !== 'capsule' && !radius.includes('%')) {
    const px = Number(radius.replace('px', ''))
    if (Number.isFinite(px) && (px < token.min || px > token.max)) {
      issues.push(`${path} must be between ${token.min} and ${token.max}`)
      return null
    }
  }
  return radius
}

export function parseMetricValue(token: TokenDefinition, value: unknown, path: string, issues: string[]): ThemeMetricValue | null {
  if (token.kind === 'length' || token.kind === 'duration' || token.kind === 'number' || token.kind === 'font-weight') {
    return parseNumericMetric(token, value, path, issues)
  }
  if (token.kind === 'radius') {
    return parseRadiusMetric(token, value, path, issues)
  }
  if (token.kind === 'font') {
    if (typeof value !== 'string') {
      issues.push(`${path} must be a string`)
      return null
    }
    const trimmed = value.trim()
    if (!isSafeCssValue(trimmed)) {
      issues.push(`${path} must be a safe font family`)
      return null
    }
    return trimmed
  }
  if (typeof value !== 'string') {
    issues.push(`${path} must be a string`)
    return null
  }
  const trimmed = value.trim()
  if (token.kind === 'easing') {
    if (!isEasingValue(trimmed)) {
      issues.push(`${path} is not a valid easing`)
      return null
    }
    return trimmed
  }
  if (token.kind === 'corner-shape') {
    if (!isCornerShapeValue(trimmed)) {
      issues.push(`${path} is not a valid corner shape`)
      return null
    }
    return trimmed
  }
  if (token.kind === 'keyword') {
    const options = token.options ?? []
    if (!options.includes(trimmed)) {
      issues.push(`${path} must be one of ${options.join(', ')}`)
      return null
    }
    return trimmed
  }
  issues.push(`${path} is not a supported metric`)
  return null
}

export function parseMetrics(raw: unknown, path: string, issues: string[]): Record<string, ThemeMetricValue> {
  const result: Record<string, ThemeMetricValue> = {}
  if (raw === undefined) {
    return result
  }
  if (!isRecord(raw)) {
    issues.push(`${path} must be an object`)
    return result
  }
  for (const [key, value] of Object.entries(raw)) {
    const token = findMetricToken(key)
    if (!token) {
      issues.push(`unknown metric token "${key}"`)
      continue
    }
    const parsed = parseMetricValue(token, value, `${path}.${key}`, issues)
    if (parsed !== null) {
      result[key] = parsed
    }
  }
  return result
}
