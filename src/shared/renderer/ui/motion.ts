export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function parseMotionTime(value: string | null | undefined): number {
  if (!value) {
    return 0
  }
  const trimmed = value.trim()
  if (!trimmed) {
    return 0
  }
  let numberText = trimmed
  let multiplier = 1
  if (trimmed.endsWith('ms')) {
    numberText = trimmed.slice(0, -2)
  } else if (trimmed.endsWith('s')) {
    numberText = trimmed.slice(0, -1)
    multiplier = 1000
  }
  const parsed = Number.parseFloat(numberText)
  if (!Number.isFinite(parsed)) {
    return 0
  }
  return parsed * multiplier
}

export function parseMotionNumber(value: string | null | undefined): number | null {
  if (!value) {
    return null
  }
  const parsed = Number.parseFloat(value.trim())
  if (!Number.isFinite(parsed)) {
    return null
  }
  return parsed
}

function computedStyleFor(element?: Element | null): CSSStyleDeclaration | null {
  if (typeof window === 'undefined' || typeof getComputedStyle !== 'function') {
    return null
  }
  const target = element ?? document.documentElement
  if (!target) {
    return null
  }
  return getComputedStyle(target)
}

export function motionCssValue(name: string, element?: Element | null, fallback = ''): string {
  const style = computedStyleFor(element)
  if (!style) {
    return fallback
  }
  const value = style.getPropertyValue(name).trim()
  if (!value) {
    return fallback
  }
  return value
}

export function motionDurationMs(name: string, element?: Element | null, fallback = 0): number {
  const value = motionCssValue(name, element, '')
  if (!value) {
    return fallback
  }
  const parsed = parseMotionTime(value)
  if (parsed < 0) {
    return 0
  }
  return parsed
}

export function motionLengthPx(name: string, element?: Element | null, fallback = 0): number {
  const value = motionCssValue(name, element, '')
  if (!value) {
    return fallback
  }
  const parsed = parseMotionNumber(value)
  if (parsed === null || parsed < 0) {
    return fallback
  }
  return parsed
}

export function motionEasing(name: string, element?: Element | null, fallback = 'ease'): string {
  return motionCssValue(name, element, fallback)
}

/**
 * The click bounce is capped at a 1% shrink (0.99). A theme with press-scale
 * 1 turns it off; a smaller press-scale does not make the bounce stronger.
 */
export function bounceScaleForPressScale(pressScale: number): number {
  if (!Number.isFinite(pressScale)) {
    return 0.99
  }
  if (pressScale >= 0.999) {
    return 1
  }
  return Math.max(0.99, Math.min(1, pressScale))
}
