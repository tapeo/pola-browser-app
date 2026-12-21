import path from 'node:path'
import { app } from 'electron'
import type { ZenImportDriver } from './platform'

export const win32ZenImportDriver: ZenImportDriver = {
  isSupported() {
    return true
  },
  dataDir() {
    return path.join(app.getPath('appData'), 'zen')
  },
  accessSettingsUrl() {
    return ''
  }
}
