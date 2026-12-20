import { resolvePlatform, type PolaPlatform } from '@/shared/common/platform'
import { darwinDefaultBrowserDriver } from './platform.darwin'
import { win32DefaultBrowserDriver } from './platform.win32'

export interface DefaultBrowserDriver {
  isInApplicationsFolder(): boolean
  setAsDefaultProtocols(): boolean
}

const DRIVERS: Record<PolaPlatform, DefaultBrowserDriver> = {
  darwin: darwinDefaultBrowserDriver,
  win32: win32DefaultBrowserDriver,
  linux: win32DefaultBrowserDriver
}

export function defaultBrowserDriverFor(platform: PolaPlatform): DefaultBrowserDriver {
  return DRIVERS[platform]
}

export const defaultBrowserDriver = defaultBrowserDriverFor(resolvePlatform(process.platform))
