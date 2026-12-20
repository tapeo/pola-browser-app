import { resolvePlatform, type PolaPlatform } from '@/shared/common/platform'
import { darwinChromeImportDriver } from './platform.darwin'
import { win32ChromeImportDriver } from './platform.win32'

export interface ChromeImportDriver {
  isSupported(): boolean
  dataDir(): string
}

const DRIVERS: Record<PolaPlatform, ChromeImportDriver> = {
  darwin: darwinChromeImportDriver,
  win32: win32ChromeImportDriver,
  linux: win32ChromeImportDriver
}

export function chromeImportDriverFor(platform: PolaPlatform): ChromeImportDriver {
  return DRIVERS[platform]
}

export const chromeImportDriver = chromeImportDriverFor(resolvePlatform(process.platform))
