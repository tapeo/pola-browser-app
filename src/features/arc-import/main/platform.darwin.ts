import path from 'node:path'
import { app } from 'electron'
import type { ArcImportDriver } from './platform'

export const darwinArcImportDriver: ArcImportDriver = {
  isSupported() {
    return true
  },
  dataDir() {
    return path.join(app.getPath('appData'), 'Arc')
  },
  accessSettingsUrl() {
    return 'x-apple.systempreferences:com.apple.preference.security?Privacy_FilesAndFolders'
  }
}
