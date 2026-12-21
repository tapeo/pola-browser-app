import type { ShellWindowDriver } from './platform'

const WINDOW_MATERIAL_OPTIONS = {
  vibrancy: 'sidebar',
  backgroundColor: '#00000000'
} as const

let lastTrafficLightsShown: boolean | null = null

export const darwinShellWindowDriver: ShellWindowDriver = {
  mainWindowChromeOptions() {
    return {
      titleBarStyle: 'hiddenInset',
      trafficLightPosition: { x: 16, y: 15 },
      ...WINDOW_MATERIAL_OPTIONS,
      visualEffectState: 'active'
    }
  },
  auxiliaryWindowChromeOptions(trafficLightPosition) {
    return {
      titleBarStyle: 'hiddenInset',
      trafficLightPosition: trafficLightPosition ?? { x: 16, y: 15 },
      ...WINDOW_MATERIAL_OPTIONS,
      visualEffectState: 'active'
    }
  },
  topChromeHeight() {
    return 0
  },
  supportsNativeBackdrop() {
    return true
  },
  configureWindow() {
    return
  },
  applyWindowTheme() {
    return
  },
  applySidebarTrafficLights(window, shown) {
    if (window.isDestroyed()) {
      return
    }
    if (lastTrafficLightsShown === shown) {
      return
    }
    lastTrafficLightsShown = shown
    window.setWindowButtonVisibility(shown)
  },
  supportsWindowPosition() {
    return true
  },
  supportsGlobalCursor() {
    return true
  }
}
