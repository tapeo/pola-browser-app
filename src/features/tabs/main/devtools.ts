import type { WebContents } from 'electron'

export function toggleDevTools(webContents: WebContents | null): boolean {
  if (!webContents || webContents.isDestroyed()) {
    return false
  }
  if (webContents.isDevToolsOpened()) {
    webContents.closeDevTools()
    webContents.focus()
    return true
  }
  webContents.openDevTools({ mode: 'right', activate: true })
  return true
}

export function ensureDevToolsDocked(webContents: WebContents | null): void {
  if (!webContents || webContents.isDestroyed()) {
    return
  }
  if (webContents.isDevToolsOpened()) {
    return
  }
  webContents.openDevTools({ mode: 'right', activate: false })
}
