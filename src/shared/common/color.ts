export interface Rgba {
  r: number
  g: number
  b: number
  a: number
}

const HEX_PATTERN = /^#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/
const SAFE_CSS_VALUE_PATTERN = /^[A-Za-z0-9 #(),.%+\-'"/]+$/
const MAX_SAFE_CSS_VALUE_LENGTH = 300
const CONTRAST_THRESHOLD = 0.55

function clamp(value: number, min: number, max: number): number {
  if (value < min) {
    return min
  }
  if (value > max) {
    return max
  }
  return value
}

function parseChannel(text: string): number | null {
  const trimmed = text.trim()
  if (!trimmed) {
    return null
  }
  const value = Number(trimmed)
  if (!Number.isFinite(value) || value < 0 || value > 255) {
    return null
  }
  return value
}

function parseAlpha(text: string): number | null {
  const trimmed = text.trim()
  if (!trimmed) {
    return null
  }
  if (trimmed.endsWith('%')) {
    const value = Number(trimmed.slice(0, -1))
    if (!Number.isFinite(value) || value < 0 || value > 100) {
      return null
    }
    return value / 100
  }
  const value = Number(trimmed)
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    return null
  }
  return value
}

function parseRgbFunction(body: string): Rgba | null {
  const trimmed = body.trim()
  let parts: string[] = []
  if (trimmed.includes(',')) {
    if (trimmed.includes('/')) {
      return null
    }
    parts = trimmed.split(',').map((part) => part.trim())
  } else {
    const slashParts = trimmed.split('/')
    if (slashParts.length > 2) {
      return null
    }
    const spaceParts = slashParts[0].trim().split(/\s+/)
    if (spaceParts.length !== 3) {
      return null
    }
    parts = [...spaceParts]
    if (slashParts.length === 2) {
      parts.push(slashParts[1].trim())
    }
  }
  if (parts.length !== 3 && parts.length !== 4) {
    return null
  }
  const red = parseChannel(parts[0])
  const green = parseChannel(parts[1])
  const blue = parseChannel(parts[2])
  if (red === null || green === null || blue === null) {
    return null
  }
  if (parts.length === 4) {
    const alpha = parseAlpha(parts[3])
    if (alpha === null) {
      return null
    }
    return { r: red, g: green, b: blue, a: alpha }
  }
  return { r: red, g: green, b: blue, a: 1 }
}

export function parseColor(value: string): Rgba | null {
  const trimmed = value.trim()
  if (!trimmed) {
    return null
  }
  const lower = trimmed.toLowerCase()
  if (lower === 'transparent') {
    return { r: 0, g: 0, b: 0, a: 0 }
  }
  const hexMatch = HEX_PATTERN.exec(lower)
  if (hexMatch) {
    let hex = hexMatch[1]
    if (hex.length === 3 || hex.length === 4) {
      let expanded = ''
      for (const character of hex) {
        expanded += character + character
      }
      hex = expanded
    }
    const red = parseInt(hex.slice(0, 2), 16)
    const green = parseInt(hex.slice(2, 4), 16)
    const blue = parseInt(hex.slice(4, 6), 16)
    let alpha = 1
    if (hex.length === 8) {
      alpha = parseInt(hex.slice(6, 8), 16) / 255
    }
    return { r: red, g: green, b: blue, a: alpha }
  }
  const functionMatch = /^(rgba?)\((.*)\)$/i.exec(trimmed)
  if (functionMatch) {
    return parseRgbFunction(functionMatch[2])
  }
  return null
}

function hexPair(value: number): string {
  const rounded = Math.round(clamp(value, 0, 255))
  return rounded.toString(16).padStart(2, '0')
}

export function formatColor(color: Rgba): string {
  const base = `#${hexPair(color.r)}${hexPair(color.g)}${hexPair(color.b)}`
  const alpha = Math.round(clamp(color.a, 0, 1) * 255)
  if (alpha === 255) {
    return base
  }
  return `${base}${alpha.toString(16).padStart(2, '0')}`
}

export function withAlpha(color: Rgba, factor: number): Rgba {
  return { ...color, a: clamp(color.a * factor, 0, 1) }
}

export function mix(first: Rgba, second: Rgba, amount: number): Rgba {
  const ratio = clamp(amount, 0, 1)
  return {
    r: first.r + (second.r - first.r) * ratio,
    g: first.g + (second.g - first.g) * ratio,
    b: first.b + (second.b - first.b) * ratio,
    a: first.a + (second.a - first.a) * ratio
  }
}

export function luminance(color: Rgba): number {
  return (0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b) / 255
}

export function contrastText(color: Rgba): string {
  if (luminance(color) < CONTRAST_THRESHOLD) {
    return '#ffffff'
  }
  return '#000000'
}

export function toOpaqueHex(color: Rgba): string | null {
  if (color.a < 1) {
    return null
  }
  return formatColor(color)
}

export function isSafeCssValue(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > MAX_SAFE_CSS_VALUE_LENGTH) {
    return false
  }
  if (!SAFE_CSS_VALUE_PATTERN.test(trimmed)) {
    return false
  }
  const lower = trimmed.toLowerCase()
  if (lower.includes('url(') || lower.includes('expression(')) {
    return false
  }
  return true
}

export function composite(foreground: Rgba, background: Rgba): Rgba {
  return { ...mix(background, foreground, foreground.a), a: 1 }
}

function linearChannel(value: number): number {
  const normalized = value / 255
  if (normalized <= 0.04045) {
    return normalized / 12.92
  }
  return ((normalized + 0.055) / 1.055) ** 2.4
}

function relativeLuminance(color: Rgba): number {
  return 0.2126 * linearChannel(color.r) + 0.7152 * linearChannel(color.g) + 0.0722 * linearChannel(color.b)
}

export function contrastRatio(foreground: Rgba, background: Rgba): number {
  const front = relativeLuminance(composite(foreground, background))
  const back = relativeLuminance(background)
  return (Math.max(front, back) + 0.05) / (Math.min(front, back) + 0.05)
}
