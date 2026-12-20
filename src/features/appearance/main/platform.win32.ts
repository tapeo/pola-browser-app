import { nativeTheme, systemPreferences } from 'electron'
import type { AppearanceDriver } from './platform'
import type { SystemColorName } from './system-color'

type WindowsSystemColorName =
  | 'window'
  | 'window-text'
  | 'highlight'
  | 'disabled-text'
  | 'hotlight'

const HIGH_CONTRAST_MAP: Partial<Record<SystemColorName, WindowsSystemColorName>> = {
  label: 'window-text',
  'window-background': 'window',
  'text-background': 'window',
  'selected-content-background': 'highlight',
  'placeholder-text': 'disabled-text',
  link: 'hotlight'
}

export interface Win32AppearanceDeps {
  shouldUseHighContrastColors(): boolean
  getColor(name: WindowsSystemColorName): string
  getAccentColor(): string
  on(event: 'accent-color-changed' | 'color-changed', listener: () => void): void
  off(event: 'accent-color-changed' | 'color-changed', listener: () => void): void
}

export function normalizeWindowsAccentColor(raw: unknown): string | null {
  if (typeof raw !== 'string') {
    return null
  }
  const trimmed = raw.trim().replace(/^#/, '')
  const match = /^([0-9a-fA-F]{6})([0-9a-fA-F]{2})?$/.exec(trimmed)
  if (!match) {
    return null
  }
  const rgb = match[1].toLowerCase()
  const alpha = match[2]?.toLowerCase()
  if (!alpha || alpha === 'ff') {
    return `#${rgb}`
  }
  return `#${rgb}${alpha}`
}

function defaultDeps(): Win32AppearanceDeps {
  return {
    shouldUseHighContrastColors: () => nativeTheme.shouldUseHighContrastColors,
    getColor: (name) => systemPreferences.getColor(name),
    getAccentColor: () => systemPreferences.getAccentColor(),
    on: (event, listener) => {
      if (typeof systemPreferences.on === 'function') {
        systemPreferences.on(event as 'accent-color-changed', listener)
      }
    },
    off: (event, listener) => {
      if (typeof systemPreferences.off === 'function') {
        systemPreferences.off(event as 'accent-color-changed', listener)
      }
    }
  }
}

export function createWin32AppearanceDriver(deps: Win32AppearanceDeps = defaultDeps()): AppearanceDriver {
  return {
    systemColor(name, fallback) {
      let highContrast = false
      try {
        highContrast = deps.shouldUseHighContrastColors()
      } catch {
        return fallback
      }
      if (!highContrast) {
        return fallback
      }
      const mapped = HIGH_CONTRAST_MAP[name]
      if (!mapped) {
        return fallback
      }
      try {
        const value = deps.getColor(mapped)
        if (value) {
          return value
        }
      } catch {
        return fallback
      }
      return fallback
    },
    accentColor() {
      try {
        return normalizeWindowsAccentColor(deps.getAccentColor())
      } catch {
        return null
      }
    },
    subscribeColorChanges(onChange) {
      try {
        deps.on('accent-color-changed', onChange)
        deps.on('color-changed', onChange)
      } catch {
        return () => undefined
      }
      return () => {
        try {
          deps.off('accent-color-changed', onChange)
          deps.off('color-changed', onChange)
        } catch {
          return
        }
      }
    }
  }
}

export const win32AppearanceDriver: AppearanceDriver = createWin32AppearanceDriver()
