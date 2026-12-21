import type { TitleBarOverlay } from 'electron'
import { WINDOWS_TITLEBAR_HEIGHT } from '@/shared/common/constants'
import type { WindowThemeOverlay } from './platform'

const DEFAULT_SYMBOL_LIGHT = '#1f1f1f'
const DEFAULT_SYMBOL_DARK = '#e5e5e5'
const DEFAULT_BG_LIGHT = '#ececec'
const DEFAULT_BG_DARK = '#323232'
const TRANSPARENT_HEX = '#00000000'

function normalizeOpaqueHex(raw: string | undefined): string | null {
  if (!raw) {
    return null
  }
  const trimmed = raw.trim()
  const short = /^#([0-9a-fA-F]{3})$/.exec(trimmed)
  if (short) {
    const [r, g, b] = short[1]
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase()
  }
  const full = /^#([0-9a-fA-F]{6})(?:[0-9a-fA-F]{2})?$/.exec(trimmed)
  if (full) {
    return `#${full[1]}`.toLowerCase()
  }
  return null
}

export function resolveOverlaySymbolColor(dark: boolean, rawColor?: string): string {
  const normalized = normalizeOpaqueHex(rawColor)
  if (normalized) {
    return normalized
  }
  return dark ? DEFAULT_SYMBOL_DARK : DEFAULT_SYMBOL_LIGHT
}

export function resolveOpaqueWindowBackground(dark: boolean, rawColor?: string): string {
  const normalized = normalizeOpaqueHex(rawColor)
  if (normalized) {
    return normalized
  }
  return dark ? DEFAULT_BG_DARK : DEFAULT_BG_LIGHT
}

export function buildTitleBarOverlay(theme?: WindowThemeOverlay): TitleBarOverlay {
  const dark = theme?.dark ?? false
  return {
    color: TRANSPARENT_HEX,
    symbolColor: resolveOverlaySymbolColor(dark, theme?.symbolColor),
    height: WINDOWS_TITLEBAR_HEIGHT
  }
}

export function buildTransparentTitleBarOverlay(): TitleBarOverlay {
  return {
    color: TRANSPARENT_HEX,
    height: WINDOWS_TITLEBAR_HEIGHT
  }
}
