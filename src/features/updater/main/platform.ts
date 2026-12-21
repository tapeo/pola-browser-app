import { resolvePlatform, type PolaPlatform } from '@/shared/common/platform'
import { UpdaterError } from './errors'
import type { UpdateInstaller } from './squirrel'
import { darwinUpdaterDriver } from './platform.darwin'
import { win32UpdaterDriver } from './platform.win32'

export interface UpdaterPlatformDriver {
  platform: PolaPlatform
  isSupported(): boolean
  isSignedBuild(): Promise<boolean>
  isInApplicationsFolder(): boolean
  stagingFileName(version: string, artifactUrl: string): string
  createInstaller(): UpdateInstaller
}

const linuxUpdaterDriver: UpdaterPlatformDriver = {
  platform: 'linux',
  isSupported() {
    return false
  },
  async isSignedBuild() {
    return false
  },
  isInApplicationsFolder() {
    return false
  },
  stagingFileName(version: string) {
    return `pola-${version}-linux.bin`
  },
  createInstaller() {
    return {
      async install() {
        throw new UpdaterError('not_ready')
      },
      quitAndInstall() {
        throw new UpdaterError('not_ready')
      }
    }
  }
}

const DRIVERS: Record<PolaPlatform, UpdaterPlatformDriver> = {
  darwin: darwinUpdaterDriver,
  win32: win32UpdaterDriver,
  linux: linuxUpdaterDriver
}

export function updaterDriverFor(platform: PolaPlatform): UpdaterPlatformDriver {
  return DRIVERS[platform]
}

export const updaterDriver = updaterDriverFor(resolvePlatform(process.platform))
