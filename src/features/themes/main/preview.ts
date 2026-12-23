import type { ThemePreview, ThemePreviewPalette, ThemeSlot } from '@/shared/common/types'

import type { ParsedTheme } from './parse'
import { resolveTheme, supportsSlot } from './resolve'
import { SYSTEM_THEME_ID, TOKEN_DEFINITIONS, isColorKind, tokenDefault } from './tokens'
import { tokenCssValue } from './token-format'

function defaultsFor(dark: boolean): Record<string, string> {
  const defaults: Record<string, string> = {}
  for (const token of TOKEN_DEFINITIONS) {
    if (isColorKind(token.kind)) {
      defaults[token.name] = String(tokenDefault(token, dark))
      continue
    }
    defaults[token.name] = tokenCssValue(token.kind, token.default)
  }
  return defaults
}

function resolveVars(vars: Record<string, string>, dark: boolean): Record<string, string> {
  const values: Record<string, string> = { ...defaultsFor(dark), ...vars }
  for (let step = 0; step < 8; step += 1) {
    let changed = false
    for (const [name, value] of Object.entries(values)) {
      const match = /^var\(--([a-z0-9-]+)\)$/.exec(value.trim())
      if (!match) {
        continue
      }
      const next = values[match[1]]
      if (next !== undefined && next !== value) {
        values[name] = next
        changed = true
      }
    }
    if (!changed) {
      break
    }
  }
  return values
}

function visible(value: string | undefined): string | undefined {
  if (!value || value === 'transparent') {
    return undefined
  }
  return value
}

function paletteFor(theme: ParsedTheme, slot: ThemeSlot): ThemePreviewPalette | undefined {
  if (!supportsSlot(theme, slot) || theme.status === 'error') {
    return undefined
  }
  const dark = slot === 'dark'
  let vars: Record<string, string> = {}
  if (theme.id !== SYSTEM_THEME_ID) {
    vars = resolveTheme(theme, dark).vars
  }
  const values = resolveVars(vars, dark)
  let sidebar = visible(values['sidebar-bg'])
  if (!sidebar) {
    sidebar = visible(values['chrome-bg'])
  }
  if (!sidebar) {
    sidebar = values['window-bg']
  }
  let essentialBorder = visible(values['essential-border'])
  if (!essentialBorder) {
    essentialBorder = values['label-3']
  }
  let essentialAvatarBg = visible(values['essential-avatar-bg'])
  if (!essentialAvatarBg) {
    essentialAvatarBg = values['fill-3']
  }
  return {
    sidebar,
    page: values['window-bg'],
    surface: values['text-bg'],
    label: values.label,
    label2: values['label-2'],
    accent: values.accent,
    fill1: values['fill-1'],
    fill2: values['fill-2'],
    separator: values.separator,
    radiusSm: values['radius-sm'],
    radiusMd: values['radius-md'],
    fontSans: values['font-sans'],
    essentialRadius: values['essential-radius'],
    essentialBorder,
    essentialAvatarBg
  }
}

export function previewForTheme(theme: ParsedTheme): ThemePreview {
  const preview: ThemePreview = {}
  const light = paletteFor(theme, 'light')
  if (light) {
    preview.light = light
  }
  const dark = paletteFor(theme, 'dark')
  if (dark) {
    preview.dark = dark
  }
  return preview
}
