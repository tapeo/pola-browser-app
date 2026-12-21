import fs from 'node:fs'
import path from 'node:path'
import { app } from 'electron'
import type { ZenImportDriver } from './platform'

function hasProfilesIni(dir: string): boolean {
  return fs.existsSync(path.join(dir, 'profiles.ini'))
}

export function resolveLinuxZenDataDir(
  homeDir?: string,
  hasIni: (dir: string) => boolean = hasProfilesIni
): string {
  const home = homeDir ?? app.getPath('home')
  const native = path.join(home, '.zen')
  if (hasIni(native)) {
    return native
  }
  const flatpak = path.join(home, '.var', 'app', 'app.zen_browser.zen', 'zen')
  if (hasIni(flatpak)) {
    return flatpak
  }
  return native
}

export const linuxZenImportDriver: ZenImportDriver = {
  isSupported() {
    return true
  },
  dataDir() {
    return resolveLinuxZenDataDir()
  },
  accessSettingsUrl() {
    return ''
  }
}
