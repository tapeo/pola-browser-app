import { composite, contrastRatio, formatColor, parseColor } from '@/shared/common/color'
import type { Rgba } from '@/shared/common/color'
import { findColorToken, tokenDefault } from './tokens'

const MIN_CONTRAST = 3
const WHITE: Rgba = { r: 255, g: 255, b: 255, a: 1 }
const BLACK: Rgba = { r: 0, g: 0, b: 0, a: 1 }

function readColor(
  vars: Record<string, string>,
  inherited: Record<string, string>,
  dark: boolean,
  name: string
): Rgba | null {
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

export function applyLoadingBarVars(
  vars: Record<string, string>,
  inherited: Record<string, string>,
  dark: boolean,
  globalExplicit: Set<string>
): void {
  if (globalExplicit.has('loading-bar') || vars['loading-bar'] !== undefined) {
    return
  }
  const accent = readColor(vars, inherited, dark, 'accent')
  const windowBackground = readColor(vars, inherited, dark, 'window-bg')
  const label = readColor(vars, inherited, dark, 'label')
  if (!accent || !windowBackground) {
    return
  }
  let backdrop = WHITE
  if (dark) {
    backdrop = BLACK
  }
  const surface = composite(windowBackground, backdrop)
  const paint = composite(accent, surface)
  if (contrastRatio(surface, paint) >= MIN_CONTRAST || !label) {
    vars['loading-bar'] = 'var(--accent)'
    return
  }
  vars['loading-bar'] = formatColor(label)
}
