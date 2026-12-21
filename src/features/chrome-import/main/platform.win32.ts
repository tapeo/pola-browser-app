import path from 'node:path'
import { app } from 'electron'
import type { ChromeImportDriver } from './platform'

export function resolveWin32ChromeDataDir(
  env: Record<string, string | undefined> = process.env,
  appDataDir?: string
): string {
  const localAppData = env.LOCALAPPDATA?.trim()
  if (localAppData) {
    return path.join(localAppData, 'Google', 'Chrome', 'User Data')
  }
  const baseAppData = appDataDir ?? app.getPath('appData')
  return path.resolve(baseAppData, '..', 'Local', 'Google', 'Chrome', 'User Data')
}

export const win32ChromeImportDriver: ChromeImportDriver = {
  isSupported() {
    return true
  },
  dataDir() {
    return resolveWin32ChromeDataDir()
  },
  accessSettingsUrl() {
    return ''
  }
}
