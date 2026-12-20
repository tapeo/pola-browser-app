import path from 'node:path'
import { app } from 'electron'
import type { ArcImportDriver } from './platform'

export const win32ArcImportDriver: ArcImportDriver = {
  isSupported() {
    return false
  },
  dataDir() {
    return path.join(app.getPath('appData'), 'Arc')
  }
}
