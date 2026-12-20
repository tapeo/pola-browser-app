import path from 'node:path'
import { app } from 'electron'
import type { ChromeImportDriver } from './platform'

export const win32ChromeImportDriver: ChromeImportDriver = {
  isSupported() {
    return false
  },
  dataDir() {
    return path.join(app.getPath('appData'), 'Google', 'Chrome')
  }
}
