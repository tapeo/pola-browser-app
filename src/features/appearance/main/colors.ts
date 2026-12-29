import { contrastRatio, formatColor, luminance, mix, parseColor } from '@/shared/common/color'
import type { Rgba } from '@/shared/common/color'

const WHITE: Rgba = { r: 255, g: 255, b: 255, a: 1 }
const BLACK: Rgba = { r: 0, g: 0, b: 0, a: 1 }
const MIN_SELECTION_TEXT_CONTRAST = 3
const PRIMARY_BUTTON_HOVER_SHADE = 0.1

export function selectionTextColor(selection: string, fallback: string): string {
  const background = parseColor(selection)
  if (!background) {
    return fallback
  }
  if (contrastRatio(WHITE, background) >= MIN_SELECTION_TEXT_CONTRAST) {
    return '#ffffff'
  }
  return '#000000'
}

export function primaryButtonColors(selection: string, text: string): Record<string, string> {
  const background = parseColor(selection)
  const label = parseColor(text)
  if (!background || !label) {
    return {}
  }
  const away = luminance(label) >= 0.5 ? BLACK : WHITE
  return {
    'button-primary-bg': formatColor(background),
    'button-primary-bg-hover': formatColor(mix(background, away, PRIMARY_BUTTON_HOVER_SHADE)),
    'button-primary-text': formatColor(label)
  }
}
