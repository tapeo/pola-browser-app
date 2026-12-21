import { resolvePlatform, type PolaPlatform } from '@/shared/common/platform'
import { darwinArcImportDriver } from './platform.darwin'
import { win32ArcImportDriver } from './platform.win32'

export interface ArcImportDriver {
  isSupported(): boolean
  dataDir(): string
  accessSettingsUrl(): string
}

const unsupportedArcImportDriver: ArcImportDriver = {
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

const DRIVERS: Record<PolaPlatform, ArcImportDriver> = {
  darwin: darwinArcImportDriver,
  win32: win32ArcImportDriver,
  linux: unsupportedArcImportDriver
}

export function arcImportDriverFor(platform: PolaPlatform): ArcImportDriver {
  return DRIVERS[platform]
}

export const arcImportPlatform = resolvePlatform(process.platform)
export const arcImportDriver = arcImportDriverFor(arcImportPlatform)
