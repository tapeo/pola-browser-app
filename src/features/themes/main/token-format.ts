export const RADIUS_UNITLESS_NUMBER_MAX = 999
export const RADIUS_MAX_PERCENT = 100
export const CORNER_SHAPE_KEYWORDS = ['round', 'squircle', 'bevel', 'notch', 'scoop']
export const CORNER_SHAPE_PATTERN = /^(round|squircle|bevel|notch|scoop|superellipse\(\s*-?\d+(?:\.\d+)?\s*\))$/
export const EASING_KEYWORDS = ['linear', 'ease', 'ease-in', 'ease-out', 'ease-in-out']
export const FONT_WEIGHT_MIN = 100
export const FONT_WEIGHT_MAX = 900
const RADIUS_SINGLE_PATTERN = /^(?:0|\d+(?:\.\d+)?(?:px|%))$/
const RADIUS_PX_PATTERN = /^(\d+(?:\.\d+)?)px$/
const SUPER_ELLIPSE_PATTERN = /^superellipse\(\s*(-?\d+(?:\.\d+)?)\s*\)$/
const MAX_LENGTH_VALUE = 300

export function tokenCssValue(kind: string, value: string | number): string {
  if (kind === 'length') {
    if (typeof value === 'number') {
      return `${value}px`
    }
    return value
  }
  if (kind === 'duration') {
    if (typeof value === 'number') {
      return `${value}ms`
    }
    return value
  }
  if (kind === 'radius') {
    if (typeof value === 'number') {
      return `${value}px`
    }
    if (value === 'capsule') {
      return '999px'
    }
    return value
  }
  return String(value)
}

export function isEasingValue(value: string): boolean {
  if (EASING_KEYWORDS.includes(value)) {
    return true
  }
  if (!value.startsWith('cubic-bezier(') || !value.endsWith(')')) {
    return false
  }
  const inner = value.slice('cubic-bezier('.length, -1)
  const parts = inner.split(',')
  if (parts.length !== 4) {
    return false
  }
  for (const part of parts) {
    const trimmed = part.trim()
    if (!trimmed) {
      return false
    }
    const number = Number(trimmed)
    if (!Number.isFinite(number)) {
      return false
    }
  }
  return true
}

function radiusGroupValues(part: string): string[] | null {
  const values = part.trim().split(/\s+/)
  if (values.length < 1 || values.length > 4) {
    return null
  }
  for (const value of values) {
    if (!RADIUS_SINGLE_PATTERN.test(value)) {
      return null
    }
    if (value.endsWith('%')) {
      const percent = Number(value.slice(0, -1))
      if (percent > RADIUS_MAX_PERCENT) {
        return null
      }
      continue
    }
    if (value.endsWith('px')) {
      const px = Number(value.slice(0, -2))
      if (px > RADIUS_UNITLESS_NUMBER_MAX) {
        return null
      }
    }
  }
  return values
}

export function parseRadiusString(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed || trimmed.length > MAX_LENGTH_VALUE) {
    return null
  }
  if (trimmed === 'capsule') {
    return 'capsule'
  }
  const parts = trimmed.split('/')
  if (parts.length > 2) {
    return null
  }
  const horizontal = radiusGroupValues(parts[0])
  if (!horizontal) {
    return null
  }
  if (parts.length === 1) {
    return horizontal.join(' ')
  }
  const vertical = radiusGroupValues(parts[1])
  if (!vertical) {
    return null
  }
  return `${horizontal.join(' ')} / ${vertical.join(' ')}`
}

export function isCornerShapeValue(raw: string): boolean {
  const trimmed = raw.trim()
  if (trimmed.length > MAX_LENGTH_VALUE || !CORNER_SHAPE_PATTERN.test(trimmed)) {
    return false
  }
  const ellipse = SUPER_ELLIPSE_PATTERN.exec(trimmed)
  if (!ellipse) {
    return true
  }
  const exponent = Number(ellipse[1])
  return exponent >= -10 && exponent <= 10
}

export function isFontWeightValue(value: number): boolean {
  return Number.isInteger(value) && value >= FONT_WEIGHT_MIN && value <= FONT_WEIGHT_MAX
}

export function isStepMultiple(value: number, step: number): boolean {
  if (!step) {
    return true
  }
  const ratio = value / step
  return Math.abs(ratio - Math.round(ratio)) < 1e-9
}

export function radiusPxValue(raw: string | number): number | null {
  if (typeof raw === 'number') {
    return raw
  }
  const match = RADIUS_PX_PATTERN.exec(raw.trim())
  if (!match) {
    return null
  }
  return Number(match[1])
}

export function concentricRadius(outer: number, border: number, padding: number): number {
  const inner = outer - border - padding
  if (inner < 0) {
    return 0
  }
  return inner
}

export const PADDING_MAX_PX = 48

export function parsePaddingString(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed || trimmed.length > MAX_LENGTH_VALUE) {
    return null
  }
  const values = trimmed.split(/\s+/)
  if (values.length < 1 || values.length > 4) {
    return null
  }
  for (const value of values) {
    if (!RADIUS_SINGLE_PATTERN.test(value)) {
      return null
    }
    if (value.endsWith('%')) {
      return null
    }
    if (value.endsWith('px')) {
      const px = Number(value.slice(0, -2))
      if (px > PADDING_MAX_PX) {
        return null
      }
    }
  }
  return values.join(' ')
}
