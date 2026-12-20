import type { BrowserWindow, BrowserWindowConstructorOptions } from 'electron'
import { resolvePlatform, type PolaPlatform } from '@/shared/common/platform'
import { darwinShellWindowDriver } from './platform.darwin'
import { win32ShellWindowDriver } from './platform.win32'

export interface TrafficLightPosition {
  x: number
  y: number
}

export interface ShellWindowDriver {
  mainWindowChromeOptions(): Partial<BrowserWindowConstructorOptions>
  auxiliaryWindowChromeOptions(trafficLightPosition?: TrafficLightPosition): Partial<BrowserWindowConstructorOptions>
  applySidebarTrafficLights(window: BrowserWindow, shown: boolean): void
}

const DRIVERS: Record<PolaPlatform, ShellWindowDriver> = {
  darwin: darwinShellWindowDriver,
  win32: win32ShellWindowDriver,
  linux: win32ShellWindowDriver
}

export function shellWindowDriverFor(platform: PolaPlatform): ShellWindowDriver {
  return DRIVERS[platform]
}

export const shellWindowDriver = shellWindowDriverFor(resolvePlatform(process.platform))
