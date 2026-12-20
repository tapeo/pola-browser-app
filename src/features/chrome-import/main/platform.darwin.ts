import path from 'node:path'
import { app } from 'electron'
import type { ChromeImportDriver } from './platform'

export const darwinChromeImportDriver: ChromeImportDriver = {
  isSupported() {
    return true
  },
  dataDir() {
    return path.join(app.getPath('appData'), 'Google', 'Chrome')
  }
}
