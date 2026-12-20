import { resolvePlatform, type PolaPlatform } from '@/shared/common/platform'
import { darwinUpdaterDriver } from './platform.darwin'
import { win32UpdaterDriver } from './platform.win32'

export interface UpdaterPlatformDriver {
  isSupported(): boolean
  isSignedBuild(): Promise<boolean>
  isInApplicationsFolder(): boolean
}

const DRIVERS: Record<PolaPlatform, UpdaterPlatformDriver> = {
  darwin: darwinUpdaterDriver,
  win32: win32UpdaterDriver,
  linux: win32UpdaterDriver
}

export function updaterDriverFor(platform: PolaPlatform): UpdaterPlatformDriver {
  return DRIVERS[platform]
}

export const updaterDriver = updaterDriverFor(resolvePlatform(process.platform))
