import { resolvePlatform, type PolaPlatform } from '@/shared/common/platform'
import { darwinDefaultBrowserDriver } from './platform.darwin'
import { linuxDefaultBrowserDriver } from './platform.linux'
import { win32DefaultBrowserDriver } from './platform.win32'

export interface DefaultBrowserDriver {
  isInApplicationsFolder(): boolean
  isDefaultBrowser(): boolean | Promise<boolean>
  setAsDefaultProtocols(): boolean | Promise<boolean>
  refreshRegistration?(): void
}

const DRIVERS: Record<PolaPlatform, DefaultBrowserDriver> = {
  darwin: darwinDefaultBrowserDriver,
  win32: win32DefaultBrowserDriver,
  linux: linuxDefaultBrowserDriver
}

export function defaultBrowserDriverFor(platform: PolaPlatform): DefaultBrowserDriver {
  return DRIVERS[platform]
}

export const defaultBrowserDriver = defaultBrowserDriverFor(resolvePlatform(process.platform))
