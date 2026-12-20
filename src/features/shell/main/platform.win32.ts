import os from 'node:os'
import type { BrowserWindow, BrowserWindowConstructorOptions, TitleBarOverlay } from 'electron'
import { WINDOWS_TITLEBAR_HEIGHT } from '@/shared/common/constants'
import type { ShellWindowDriver, WindowThemeOverlay } from './platform'

export type WindowsBackdropMaterial = 'tabbed' | 'mica'

const WIN11_FIRST_BUILD = 22000
const WIN11_TABBED_BUILD = 22621

const DEFAULT_SYMBOL_LIGHT = '#1f1f1f'
const DEFAULT_SYMBOL_DARK = '#e5e5e5'
const DEFAULT_BG_LIGHT = '#ececec'
const DEFAULT_BG_DARK = '#323232'
const TRANSPARENT_HEX = '#00000000'

export function parseWindowsBuild(release: string): number | null {
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(release.trim())
  if (!match) {
    return null
  }
  const major = Number.parseInt(match[1], 10)
  const build = Number.parseInt(match[3], 10)
  if (!Number.isFinite(major) || !Number.isFinite(build) || major < 10) {
    return null
  }
  return build
}

export function resolveWindowsMaterial(release: string): WindowsBackdropMaterial | null {
  const build = parseWindowsBuild(release)
  if (build === null || build < WIN11_FIRST_BUILD) {
    return null
  }
  if (build >= WIN11_TABBED_BUILD) {
    return 'tabbed'
  }
  return 'mica'
}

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

export function createWin32ShellWindowDriver(release: string = os.release()): ShellWindowDriver {
  const material = resolveWindowsMaterial(release)

  const chromeOptions = (theme?: WindowThemeOverlay): Partial<BrowserWindowConstructorOptions> => {
    const dark = theme?.dark ?? false
    const base: Partial<BrowserWindowConstructorOptions> = {
      titleBarStyle: 'hidden',
      titleBarOverlay: buildTitleBarOverlay(theme),
      autoHideMenuBar: true
    }
    if (material) {
      return {
        ...base,
        backgroundMaterial: material,
        backgroundColor: TRANSPARENT_HEX
      }
    }
    return {
      ...base,
      backgroundColor: resolveOpaqueWindowBackground(dark, theme?.backgroundColor)
    }
  }

  return {
    mainWindowChromeOptions(theme) {
      return chromeOptions(theme)
    },
    auxiliaryWindowChromeOptions(_trafficLightPosition, theme) {
      return chromeOptions(theme)
    },
    topChromeHeight() {
      return WINDOWS_TITLEBAR_HEIGHT
    },
    supportsNativeBackdrop() {
      return material !== null
    },
    configureWindow(window: BrowserWindow) {
      if (window.isDestroyed()) {
        return
      }
      if (typeof window.setMenuBarVisibility === 'function') {
        window.setMenuBarVisibility(false)
      }
    },
    applyWindowTheme(window: BrowserWindow, theme: WindowThemeOverlay) {
      if (window.isDestroyed()) {
        return
      }
      if (typeof window.setTitleBarOverlay === 'function') {
        try {
          window.setTitleBarOverlay(buildTitleBarOverlay(theme))
        } catch {}
      }
      if (!material && typeof window.setBackgroundColor === 'function') {
        try {
          window.setBackgroundColor(resolveOpaqueWindowBackground(theme.dark, theme.backgroundColor))
        } catch {}
      }
    },
    applySidebarTrafficLights() {
      return
    }
  }
}

export const win32ShellWindowDriver: ShellWindowDriver = createWin32ShellWindowDriver()
