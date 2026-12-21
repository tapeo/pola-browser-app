import path from 'node:path'
import { app } from 'electron'
import type { ChromeImportDriver } from './platform'

export function resolveLinuxChromeDataDir(appDataDir?: string): string {
  const base = appDataDir ?? app.getPath('appData')
  return path.join(base, 'google-chrome')
}

export const linuxChromeImportDriver: ChromeImportDriver = {
  isSupported() {
    return true
  },
  dataDir() {
    return resolveLinuxChromeDataDir()
  },
  accessSettingsUrl() {
    return ''
  }
}
