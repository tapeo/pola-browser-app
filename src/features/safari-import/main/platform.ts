import { resolvePlatform, type PolaPlatform } from '@/shared/common/platform'
import { darwinSafariImportDriver } from './platform.darwin'
import { win32SafariImportDriver } from './platform.win32'

export interface SafariImportDriver {
  isSupported(): boolean
  bookmarksPath(): string
  faviconCachePath(): string
  accessSettingsUrl(): string
}

const DRIVERS: Record<PolaPlatform, SafariImportDriver> = {
  darwin: darwinSafariImportDriver,
  win32: win32SafariImportDriver,
  linux: win32SafariImportDriver
}

export function safariImportDriverFor(platform: PolaPlatform): SafariImportDriver {
  return DRIVERS[platform]
}

export const safariImportDriver = safariImportDriverFor(resolvePlatform(process.platform))
