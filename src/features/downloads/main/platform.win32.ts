import type { DownloadsDriver } from './platform'

export const win32DownloadsDriver: DownloadsDriver = {
  platform: 'win32',
  notifyDownloadCompleted() {
    return
  }
}
