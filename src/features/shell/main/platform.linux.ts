import type { BrowserWindow, BrowserWindowConstructorOptions } from 'electron'
import { WINDOWS_TITLEBAR_HEIGHT } from '@/shared/common/constants'
import type { ShellWindowDriver, WindowThemeOverlay } from './platform'
import { buildTransparentTitleBarOverlay, resolveOpaqueWindowBackground } from './platform.titlebar'

export function isWaylandSession(env: Record<string, string | undefined> = process.env): boolean {
  return env.XDG_SESSION_TYPE === 'wayland' || Boolean(env.WAYLAND_DISPLAY)
}

export function createLinuxShellWindowDriver(env: Record<string, string | undefined> = process.env): ShellWindowDriver {
  const wayland = isWaylandSession(env)

  const chromeOptions = (theme?: WindowThemeOverlay): Partial<BrowserWindowConstructorOptions> => {
    const dark = theme?.dark ?? false
    return {
      titleBarStyle: 'hidden',
      titleBarOverlay: buildTransparentTitleBarOverlay(),
      autoHideMenuBar: true,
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
      return false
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
          window.setTitleBarOverlay(buildTransparentTitleBarOverlay())
        } catch {}
      }
      if (typeof window.setBackgroundColor === 'function') {
        try {
          window.setBackgroundColor(resolveOpaqueWindowBackground(theme.dark, theme.backgroundColor))
        } catch {}
      }
    },
    applySidebarTrafficLights() {
      return
    },
    supportsWindowPosition() {
      return !wayland
    },
    supportsGlobalCursor() {
      return !wayland
    },
    installAppActions() {
      return
    }
  }
}

export const linuxShellWindowDriver: ShellWindowDriver = createLinuxShellWindowDriver()
