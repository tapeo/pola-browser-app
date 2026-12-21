import fs from 'node:fs'
import path from 'node:path'
import { app } from 'electron'
import type { ArcImportDriver } from './platform'

const ARC_PACKAGE_PREFIX = /^TheBrowserCompany\.Arc_/i

function isFile(target: string): boolean {
  try {
    return fs.statSync(target).isFile()
  } catch {
    return false
  }
}

function isDir(target: string): boolean {
  try {
    return fs.statSync(target).isDirectory()
  } catch {
    return false
  }
}

export function resolveWin32ArcDataDir(
  env: Record<string, string | undefined> = process.env,
  appDataDir?: string
): string {
  const localAppData = env.LOCALAPPDATA?.trim() || path.resolve(appDataDir ?? app.getPath('appData'), '..', 'Local')
  const packagesDir = path.join(localAppData, 'Packages')
  let firstExistingDir: string | null = null
  try {
    const entries = fs.readdirSync(packagesDir, { withFileTypes: true })
    for (const entry of entries) {
      if (!entry.isDirectory() || !ARC_PACKAGE_PREFIX.test(entry.name)) {
        continue
      }
      const candidate = path.join(packagesDir, entry.name, 'LocalCache', 'Local', 'Arc')
      if (isFile(path.join(candidate, 'StorableSidebar.json'))) {
        return candidate
      }
      if (!firstExistingDir && isDir(candidate)) {
        firstExistingDir = candidate
      }
    }
  } catch {}
  if (firstExistingDir) {
    return firstExistingDir
  }
  return path.join(localAppData, 'Arc')
}

export const win32ArcImportDriver: ArcImportDriver = {
  isSupported() {
    return true
  },
  dataDir() {
    return resolveWin32ArcDataDir()
  },
  accessSettingsUrl() {
    return ''
  }
}
