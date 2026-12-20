import { app } from 'electron'
import type { DownloadsDriver } from './platform'

export const darwinDownloadsDriver: DownloadsDriver = {
  platform: 'darwin',
  notifyDownloadCompleted(filePath) {
    try {
      app.dock?.downloadFinished(filePath)
    } catch {
      return
    }
  }
}
