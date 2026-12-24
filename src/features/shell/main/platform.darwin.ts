import { app, Menu } from 'electron'
import type { ShellWindowDriver, SidebarTrafficLights } from './platform'

const WINDOW_MATERIAL_OPTIONS = {
  vibrancy: 'sidebar',
  backgroundColor: '#00000000'
} as const

const TRAFFIC_LIGHTS_INSET = 16
const TRAFFIC_LIGHTS_TOP = 15
const TRAFFIC_LIGHTS_WIDTH = 60

const lastTrafficLightsShown = new WeakMap<object, boolean>()
const lastTrafficLightsX = new WeakMap<object, number>()

function trafficLightsX({ side, windowWidth }: SidebarTrafficLights): number {
  if (side === 'right') {
    return windowWidth - TRAFFIC_LIGHTS_INSET - TRAFFIC_LIGHTS_WIDTH
  }
  return TRAFFIC_LIGHTS_INSET
}

export const darwinShellWindowDriver: ShellWindowDriver = {
  mainWindowChromeOptions() {
    return {
      titleBarStyle: 'hiddenInset',
      trafficLightPosition: { x: TRAFFIC_LIGHTS_INSET, y: TRAFFIC_LIGHTS_TOP },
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
  applySidebarTrafficLights(window, lights) {
    if (window.isDestroyed()) {
      return
    }
    if (lastTrafficLightsShown.get(window) !== lights.shown) {
      lastTrafficLightsShown.set(window, lights.shown)
      window.setWindowButtonVisibility(lights.shown)
    }
    const x = trafficLightsX(lights)
    if (window.isFullScreen() || lastTrafficLightsX.get(window) === x) {
      return
    }
    lastTrafficLightsX.set(window, x)
    window.setWindowButtonPosition({ x, y: TRAFFIC_LIGHTS_TOP })
  },
  supportsWindowPosition() {
    return true
  },
  supportsGlobalCursor() {
    return true
  },
  installAppActions(actions) {
    if (!app.dock) {
      return
    }
    try {
      app.dock.setMenu(
        Menu.buildFromTemplate([
          {
            label: actions.newWindowLabel,
            click: () => actions.newWindow()
          }
        ])
      )
    } catch {
      // dock menu is optional
    }
  }
}
