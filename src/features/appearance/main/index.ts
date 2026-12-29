import { nativeTheme } from 'electron'
import { z } from 'zod'
import type { AppearanceState } from '@/shared/common/types'
import { SYSTEM_FALLBACK_DARK, SYSTEM_FALLBACK_LIGHT, SYSTEM_PROFILE_COLORS_DARK, SYSTEM_PROFILE_COLORS_LIGHT } from '@/shared/common/systemColors'
import type { FeatureContext } from '@/shared/main/feature'
import { primaryButtonColors, selectionTextColor } from './colors'
import { appearanceDriver } from './platform'

const appearanceSchema = z.object({
  dark: z.boolean(),
  colors: z.record(z.string(), z.string())
})

let ctxRef: FeatureContext | null = null
let handle: { get(): AppearanceState; update(mutate: (draft: AppearanceState) => void): void } | null = null
let unsubscribeColorChanges: (() => void) | null = null

function normalizeHex(value: unknown, fallback: string): string {
  if (typeof value !== 'string') {
    return fallback
  }
  const trimmed = value.trim()
  if (!trimmed) {
    return fallback
  }
  if (trimmed.startsWith('#')) {
    return trimmed
  }
  if (/^[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(trimmed)) {
    return `#${trimmed}`
  }
  return fallback
}

function systemColor(name: Parameters<typeof appearanceDriver.systemColor>[0], fallback: string): string {
  return appearanceDriver.systemColor(name, fallback)
}

function accentColor(fallback: string): string {
  return normalizeHex(appearanceDriver.accentColor(), fallback)
}

function labelLuminance(value: string): number | null {
  const match = /^#([0-9a-fA-F]{6})([0-9a-fA-F]{2})?$/.exec(value)
  if (!match) {
    return null
  }
  const red = parseInt(match[1].slice(0, 2), 16) / 255
  const green = parseInt(match[1].slice(2, 4), 16) / 255
  const blue = parseInt(match[1].slice(4, 6), 16) / 255
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

function buildState(): AppearanceState {
  const dark = nativeTheme.shouldUseDarkColors
  const fallback = dark ? SYSTEM_FALLBACK_DARK : SYSTEM_FALLBACK_LIGHT
  const systemLabel = systemColor('label', fallback.label)
  const luminance = labelLuminance(systemLabel)
  const mismatched = luminance !== null && (dark ? luminance < 0.5 : luminance > 0.5)
  if (mismatched) {
    const colors: Record<string, string> = { ...fallback }
    const selection = fallback.selection
    const selectionText = selectionTextColor(selection, fallback['selection-text'])
    colors['selection-text'] = selectionText
    Object.assign(colors, primaryButtonColors(selection, selectionText))
    const profiles = dark ? SYSTEM_PROFILE_COLORS_DARK : SYSTEM_PROFILE_COLORS_LIGHT
    for (const [name, value] of Object.entries(profiles)) {
      colors[`profile-${name}`] = value
    }
    return { dark, colors }
  }
  const accent = accentColor(fallback.accent)
  const textBackground = systemColor('text-background', fallback['text-bg'])
  const windowBackground = systemColor('window-background', fallback['window-bg'])
  let resolvedWindowBackground = windowBackground
  if (dark && windowBackground.toUpperCase() === textBackground.toUpperCase()) {
    resolvedWindowBackground = fallback['window-bg']
  }
  const selection = systemColor('selected-content-background', fallback.selection)
  const selectionText = selectionTextColor(selection, fallback['selection-text'])
  const colors: Record<string, string> = {
    label: systemLabel,
    'label-2': systemColor('secondary-label', fallback['label-2']),
    'label-3': systemColor('tertiary-label', fallback['label-3']),
    separator: systemColor('separator', fallback.separator),
    accent,
    selection,
    'selection-text': selectionText,
    ...primaryButtonColors(selection, selectionText),
    'focus-ring': systemColor('keyboard-focus-indicator', fallback['focus-ring']),
    'window-bg': resolvedWindowBackground,
    'text-bg': textBackground,
    placeholder: systemColor('placeholder-text', fallback.placeholder),
    link: systemColor('link', fallback.link)
  }
  const profiles = dark ? SYSTEM_PROFILE_COLORS_DARK : SYSTEM_PROFILE_COLORS_LIGHT
  for (const [name, value] of Object.entries(profiles)) {
    colors[`profile-${name}`] = value
  }
  return { dark, colors }
}

function refresh(): void {
  if (!handle) {
    return
  }
  const next = buildState()
  const current = handle.get()
  if (current.dark === next.dark && JSON.stringify(current.colors) === JSON.stringify(next.colors)) {
    return
  }
  handle.update((draft) => {
    draft.dark = next.dark
    draft.colors = next.colors
  })
  ctxRef?.ui.notify()
}

export function registerAppearance(ctx: FeatureContext): void {
  ctxRef = ctx
  const handleRef = ctx.store.register<AppearanceState>('appearance', {
    version: 1,
    schema: appearanceSchema,
    createDefault: buildState,
    persistent: false
  })
  handle = handleRef
  ctx.view.register(() => ({ appearance: handle ? { ...handle.get() } : undefined }))
}

export function startAppearance(): void {
  nativeTheme.on('updated', refresh)
  unsubscribeColorChanges = appearanceDriver.subscribeColorChanges(refresh)
}

export function stopAppearance(): void {
  nativeTheme.off('updated', refresh)
  if (unsubscribeColorChanges) {
    unsubscribeColorChanges()
    unsubscribeColorChanges = null
  }
}
