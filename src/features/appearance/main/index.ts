import { nativeTheme, systemPreferences } from 'electron'
import { z } from 'zod'
import type { AppearanceState } from '@/shared/common/types'
import type { FeatureContext } from '@/shared/main/feature'

const appearanceSchema = z.object({
  dark: z.boolean(),
  colors: z.record(z.string(), z.string())
})

const PROFILE_COLORS_LIGHT: Record<string, string> = {
  red: '#ff3b30',
  orange: '#ff9500',
  yellow: '#ffcc00',
  green: '#34c759',
  teal: '#30b0c7',
  blue: '#007aff',
  purple: '#af52de',
  pink: '#ff2d55'
}

const PROFILE_COLORS_DARK: Record<string, string> = {
  red: '#ff453a',
  orange: '#ff9f0a',
  yellow: '#ffd60a',
  green: '#30d158',
  teal: '#64d2ff',
  blue: '#0a84ff',
  purple: '#bf5af2',
  pink: '#ff375f'
}

const FALLBACK_LIGHT: Record<string, string> = {
  label: 'rgba(0, 0, 0, 0.85)',
  'label-2': 'rgba(0, 0, 0, 0.5)',
  'label-3': 'rgba(0, 0, 0, 0.26)',
  separator: 'rgba(0, 0, 0, 0.1)',
  accent: '#007aff',
  selection: '#0064e1',
  'focus-ring': 'rgba(0, 122, 255, 0.5)',
  'window-bg': '#ececec',
  'text-bg': '#ffffff',
  placeholder: 'rgba(0, 0, 0, 0.25)',
  link: '#0068da'
}

const FALLBACK_DARK: Record<string, string> = {
  label: 'rgba(255, 255, 255, 0.85)',
  'label-2': 'rgba(255, 255, 255, 0.55)',
  'label-3': 'rgba(255, 255, 255, 0.25)',
  separator: 'rgba(255, 255, 255, 0.1)',
  accent: '#0a84ff',
  selection: '#0058d0',
  'focus-ring': 'rgba(10, 132, 255, 0.5)',
  'window-bg': '#323232',
  'text-bg': '#1e1e1e',
  placeholder: 'rgba(255, 255, 255, 0.25)',
  link: '#419cff'
}

let ctxRef: FeatureContext | null = null
let handle: { get(): AppearanceState; update(mutate: (draft: AppearanceState) => void): void } | null = null
let nativeSubscriptions: number[] = []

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

function systemColor(name: Parameters<typeof systemPreferences.getColor>[0], fallback: string): string {
  try {
    const value = systemPreferences.getColor(name)
    if (value) {
      return value
    }
  } catch {
    return fallback
  }
  return fallback
}

function accentColor(fallback: string): string {
  try {
    const value = systemPreferences.getAccentColor()
    return normalizeHex(value, fallback)
  } catch {
    return fallback
  }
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
  const fallback = dark ? FALLBACK_DARK : FALLBACK_LIGHT
  const systemLabel = systemColor('label', fallback.label)
  const luminance = labelLuminance(systemLabel)
  const mismatched = luminance !== null && (dark ? luminance < 0.5 : luminance > 0.5)
  if (mismatched) {
    const colors: Record<string, string> = { ...fallback }
    const profiles = dark ? PROFILE_COLORS_DARK : PROFILE_COLORS_LIGHT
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
  const colors: Record<string, string> = {
    label: systemLabel,
    'label-2': systemColor('secondary-label', fallback['label-2']),
    'label-3': systemColor('tertiary-label', fallback['label-3']),
    separator: systemColor('separator', fallback.separator),
    accent,
    selection: systemColor('selected-content-background', fallback.selection),
    'focus-ring': systemColor('keyboard-focus-indicator', fallback['focus-ring']),
    'window-bg': resolvedWindowBackground,
    'text-bg': textBackground,
    placeholder: systemColor('placeholder-text', fallback.placeholder),
    link: systemColor('link', fallback.link)
  }
  const profiles = dark ? PROFILE_COLORS_DARK : PROFILE_COLORS_LIGHT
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
  try {
    nativeSubscriptions = [
      systemPreferences.subscribeNotification('AppleColorPreferencesChangedNotification', refresh),
      systemPreferences.subscribeNotification('AppleInterfaceThemeChangedNotification', refresh)
    ]
  } catch {
    nativeSubscriptions = []
  }
}

export function stopAppearance(): void {
  nativeTheme.off('updated', refresh)
  for (const id of nativeSubscriptions) {
    try {
      systemPreferences.unsubscribeNotification(id)
    } catch {
      continue
    }
  }
  nativeSubscriptions = []
}
