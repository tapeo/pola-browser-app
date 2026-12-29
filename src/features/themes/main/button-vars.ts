import { composite, contrastRatio, formatColor, luminance, mix, parseColor } from '@/shared/common/color'
import type { Rgba } from '@/shared/common/color'
import { findColorToken, tokenDefault } from './tokens'

const WHITE: Rgba = { r: 255, g: 255, b: 255, a: 1 }
const BLACK: Rgba = { r: 0, g: 0, b: 0, a: 1 }
const MIN_TEXT_CONTRAST = 4.5
const SHADE_STEPS = [0, 0.05, 0.1, 0.15, 0.2]
const HOVER_SHADE = 0.1

const BACKGROUND = 'button-primary-bg'
const BACKGROUND_HOVER = 'button-primary-bg-hover'
const TEXT = 'button-primary-text'
const SOURCE_TOKENS = ['accent', 'selection-text', BACKGROUND, TEXT]

function shadeAwayFrom(text: Rgba): Rgba {
  if (luminance(text) >= 0.5) {
    return BLACK
  }
  return WHITE
}

function shadeForText(background: Rgba, text: Rgba): Rgba {
  for (const step of SHADE_STEPS) {
    const shaded = mix(background, shadeAwayFrom(text), step)
    if (contrastRatio(text, shaded) >= MIN_TEXT_CONTRAST) {
      return shaded
    }
  }
  return background
}

function readableText(background: Rgba, preferred: Rgba): Rgba {
  if (contrastRatio(preferred, background) >= MIN_TEXT_CONTRAST) {
    return preferred
  }
  if (contrastRatio(WHITE, background) >= contrastRatio(BLACK, background)) {
    return WHITE
  }
  return BLACK
}

export function applyPrimaryButtonVars(
  vars: Record<string, string>,
  inherited: Record<string, string>,
  dark: boolean,
  globalExplicit: Set<string>
): void {
  if (!SOURCE_TOKENS.some((name) => vars[name] !== undefined)) {
    return
  }

  const readColor = (name: string): Rgba | null => {
    const value = vars[name] ?? inherited[name]
    if (value !== undefined) {
      return parseColor(value)
    }
    const token = findColorToken(name)
    if (!token) {
      return null
    }
    return parseColor(String(tokenDefault(token, dark)))
  }
  const isExplicit = (name: string): boolean => vars[name] !== undefined || globalExplicit.has(name)

  let backgroundSource = 'accent'
  if (isExplicit(BACKGROUND)) {
    backgroundSource = BACKGROUND
  }
  let textSource = 'selection-text'
  if (isExplicit(TEXT)) {
    textSource = TEXT
  }
  const surface = readColor('window-bg')
  const paint = readColor(backgroundSource)
  const preferredText = readColor(textSource)
  if (!surface || !paint || !preferredText) {
    return
  }

  let background = composite(paint, surface)
  if (!isExplicit(BACKGROUND)) {
    background = shadeForText(background, preferredText)
    vars[BACKGROUND] = formatColor(background)
  }
  let text = preferredText
  if (vars[TEXT] === undefined) {
    text = readableText(background, preferredText)
    vars[TEXT] = formatColor(text)
  }
  if (!isExplicit(BACKGROUND_HOVER)) {
    vars[BACKGROUND_HOVER] = formatColor(mix(background, shadeAwayFrom(text), HOVER_SHADE))
  }
}
