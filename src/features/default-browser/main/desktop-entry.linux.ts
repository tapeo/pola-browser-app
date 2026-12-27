import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { AppImage } from '@/shared/main/app-image'

export const LINUX_DESKTOP_FILE = 'com.polabrowser.pola.desktop'

const ICON_FILE = path.join('icons', 'hicolor', '512x512', 'apps', 'pola.png')

export function userDataHome(): string {
  return process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share')
}

export function applicationsDir(dataHome: string): string {
  return path.join(dataHome, 'applications')
}

function quoteCommand(file: string): string {
  const quoted = file.replace(/["`$\\]/g, '\\$&').replace(/%/g, '%%')
  return `"${quoted}"`.replace(/\\/g, '\\\\')
}

export function pointDesktopEntryTo(entry: string, file: string): string {
  return entry.replace(/^Exec=\S+/gm, () => `Exec=${quoteCommand(file)}`)
}

function writeEntry(appImage: AppImage, target: string): void {
  const bundled = fs.readFileSync(path.join(appImage.contentsDir, LINUX_DESKTOP_FILE), 'utf8')
  fs.writeFileSync(target, pointDesktopEntryTo(bundled, appImage.file))
}

export function installDesktopEntry(appImage: AppImage, dataHome: string): void {
  const icon = path.join(dataHome, ICON_FILE)
  fs.mkdirSync(path.dirname(icon), { recursive: true })
  fs.copyFileSync(path.join(appImage.contentsDir, 'usr', 'share', ICON_FILE), icon)
  fs.mkdirSync(applicationsDir(dataHome), { recursive: true })
  writeEntry(appImage, path.join(applicationsDir(dataHome), LINUX_DESKTOP_FILE))
}

export function refreshDesktopEntry(appImage: AppImage, dataHome: string): void {
  const target = path.join(applicationsDir(dataHome), LINUX_DESKTOP_FILE)
  if (fs.existsSync(target)) {
    writeEntry(appImage, target)
  }
}
