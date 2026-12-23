import os from 'node:os'
import { app, type BrowserWindow, type BrowserWindowConstructorOptions } from 'electron'
import { WINDOWS_TITLEBAR_HEIGHT } from '@/shared/common/constants'
import type { ShellWindowDriver, WindowThemeOverlay } from './platform'
import { buildTitleBarOverlay, resolveOpaqueWindowBackground } from './platform.titlebar'

export { buildTitleBarOverlay, resolveOpaqueWindowBackground, resolveOverlaySymbolColor } from './platform.titlebar'

export type WindowsBackdropMaterial = 'tabbed' | 'mica'

const WIN11_FIRST_BUILD = 22000
const WIN11_TABBED_BUILD = 22621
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
    },
    supportsWindowPosition() {
      return true
    },
    supportsGlobalCursor() {
      return true
    },
    installAppActions(actions) {
      try {
        void (async () => {
          try {
            await app.setUserTasks([
              {
                program: process.execPath,
                arguments: '--new-window',
                iconPath: process.execPath,
                iconIndex: 0,
                title: actions.newWindowLabel,
                description: actions.newWindowLabel
              }
            ])
          } catch {
            // jump list is optional
          }
        })()
      } catch {
        // jump list is optional
      }
    }
  }
}

export const win32ShellWindowDriver: ShellWindowDriver = createWin32ShellWindowDriver()
