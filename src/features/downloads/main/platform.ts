import { resolvePlatform, type PolaPlatform } from '@/shared/common/platform'
import { darwinDownloadsDriver } from './platform.darwin'
import { win32DownloadsDriver } from './platform.win32'

export interface DownloadsDriver {
  platform: PolaPlatform
  notifyDownloadCompleted(filePath: string): void
}

const linuxDownloadsDriver: DownloadsDriver = {
  platform: 'linux',
  notifyDownloadCompleted() {
    return
  }
}

const DRIVERS: Record<PolaPlatform, DownloadsDriver> = {
  darwin: darwinDownloadsDriver,
  win32: win32DownloadsDriver,
  linux: linuxDownloadsDriver
}

export function downloadsDriverFor(platform: PolaPlatform): DownloadsDriver {
  return DRIVERS[platform]
}

export const downloadsDriver = downloadsDriverFor(resolvePlatform(process.platform))
