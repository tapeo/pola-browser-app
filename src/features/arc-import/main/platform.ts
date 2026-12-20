import { resolvePlatform, type PolaPlatform } from '@/shared/common/platform'
import { darwinArcImportDriver } from './platform.darwin'
import { win32ArcImportDriver } from './platform.win32'

export interface ArcImportDriver {
  isSupported(): boolean
  dataDir(): string
}

const DRIVERS: Record<PolaPlatform, ArcImportDriver> = {
  darwin: darwinArcImportDriver,
  win32: win32ArcImportDriver,
  linux: win32ArcImportDriver
}

export function arcImportDriverFor(platform: PolaPlatform): ArcImportDriver {
  return DRIVERS[platform]
}

export const arcImportDriver = arcImportDriverFor(resolvePlatform(process.platform))
