import type { BrowserWindow, BrowserWindowConstructorOptions } from 'electron'
import { resolvePlatform, type PolaPlatform } from '@/shared/common/platform'
import type { SidebarPosition } from '@/shared/common/types'
import { darwinShellWindowDriver } from './platform.darwin'
import { linuxShellWindowDriver } from './platform.linux'
import { win32ShellWindowDriver } from './platform.win32'

export interface TrafficLightPosition {
  x: number
  y: number
}

export interface SidebarTrafficLights {
  shown: boolean
  side: SidebarPosition
  windowWidth: number
}

export interface WindowThemeOverlay {
  dark: boolean
  symbolColor?: string
  backgroundColor?: string
}

export interface ShellWindowDriver {
  mainWindowChromeOptions(theme?: WindowThemeOverlay): Partial<BrowserWindowConstructorOptions>
  auxiliaryWindowChromeOptions(
    trafficLightPosition?: TrafficLightPosition,
    theme?: WindowThemeOverlay
  ): Partial<BrowserWindowConstructorOptions>
  topChromeHeight(): number
  supportsNativeBackdrop(): boolean
  configureWindow(window: BrowserWindow): void
  applyWindowTheme(window: BrowserWindow, theme: WindowThemeOverlay): void
  applySidebarTrafficLights(window: BrowserWindow, lights: SidebarTrafficLights): void
  supportsWindowPosition(): boolean
  supportsGlobalCursor(): boolean
  installAppActions(actions: { newWindowLabel: string; newWindow: () => void }): void
}

const DRIVERS: Record<PolaPlatform, ShellWindowDriver> = {
  darwin: darwinShellWindowDriver,
  win32: win32ShellWindowDriver,
  linux: linuxShellWindowDriver
}

export function shellWindowDriverFor(platform: PolaPlatform): ShellWindowDriver {
  return DRIVERS[platform]
}

export const shellWindowDriver = shellWindowDriverFor(resolvePlatform(process.platform))
