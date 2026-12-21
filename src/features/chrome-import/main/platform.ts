import { resolvePlatform, type PolaPlatform } from '@/shared/common/platform'
import { darwinChromeImportDriver } from './platform.darwin'
import { win32ChromeImportDriver } from './platform.win32'

export interface ChromeImportDriver {
  isSupported(): boolean
  dataDir(): string
  accessSettingsUrl(): string
}

const unsupportedChromeImportDriver: ChromeImportDriver = {
  isSupported() {
    return false
  },
  dataDir() {
    return ''
  },
  accessSettingsUrl() {
    return ''
  }
}

const DRIVERS: Record<PolaPlatform, ChromeImportDriver> = {
  darwin: darwinChromeImportDriver,
  win32: win32ChromeImportDriver,
  linux: unsupportedChromeImportDriver
}

export function chromeImportDriverFor(platform: PolaPlatform): ChromeImportDriver {
  return DRIVERS[platform]
}

export const chromeImportPlatform = resolvePlatform(process.platform)
export const chromeImportDriver = chromeImportDriverFor(chromeImportPlatform)
