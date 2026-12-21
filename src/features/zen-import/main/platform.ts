import { resolvePlatform, type PolaPlatform } from '@/shared/common/platform'
import { darwinZenImportDriver } from './platform.darwin'
import { linuxZenImportDriver } from './platform.linux'
import { win32ZenImportDriver } from './platform.win32'

export interface ZenImportDriver {
  isSupported(): boolean
  dataDir(): string
  accessSettingsUrl(): string
}

const DRIVERS: Record<PolaPlatform, ZenImportDriver> = {
  darwin: darwinZenImportDriver,
  win32: win32ZenImportDriver,
  linux: linuxZenImportDriver
}

export function zenImportDriverFor(platform: PolaPlatform): ZenImportDriver {
  return DRIVERS[platform]
}

export const zenImportPlatform = resolvePlatform(process.platform)
export const zenImportDriver = zenImportDriverFor(zenImportPlatform)
