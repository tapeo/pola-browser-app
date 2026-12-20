import path from 'node:path'
import { app } from 'electron'
import type { BrowserWindow, DownloadItem, WebContents } from 'electron'
import { formatBytes, tildifyPath } from '@/shared/common/format'
import type { DownloadPrompt } from '@/shared/common/types'
import { showMessageSync, showSave } from '@/shared/main/dialogs'
import { presentWindow } from '@/shared/main/background-windows'
import { getMainWindow } from '@/features/shell/main'

function hostnameOf(value: string): string {
  try {
    const parsed = new URL(value)
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'ftp:') {
      return parsed.hostname
    }
    if (parsed.protocol === 'blob:') {
      return hostnameOf(parsed.pathname)
    }
  } catch {
    return ''
  }
  return ''
}

function downloadSource(item: DownloadItem, webContents: WebContents): string {
  let host = hostnameOf(item.getURL())
  if (!host && !webContents.isDestroyed()) {
    host = hostnameOf(webContents.getURL())
  }
  return host
}

function promptDetail(
  sizeBytes: number,
  source: string,
  directory: string,
  uniqueName: string,
  filename: string
): string {
  const lines: string[] = []
  if (sizeBytes > 0 && source) {
    lines.push(`${formatBytes(sizeBytes)} from ${source}`)
  } else if (sizeBytes > 0) {
    lines.push(formatBytes(sizeBytes))
  } else if (source) {
    lines.push(`From ${source}`)
  }
  const folder = tildifyPath(directory, app.getPath('home'))
  if (uniqueName !== filename) {
    lines.push(`Saves to ${folder} as “${uniqueName}”`)
  } else {
    lines.push(`Saves to ${folder}`)
  }
  return lines.join('\n')
}

function presentMainWindow(): BrowserWindow | null {
  const windowRef = getMainWindow()
  if (!windowRef || windowRef.isDestroyed()) {
    return null
  }
  if (windowRef.isMinimized()) {
    windowRef.restore()
  }
  presentWindow(windowRef)
  return windowRef
}

function askSavePath(windowRef: BrowserWindow | null, defaultPath: string, filename: string): string | null {
  const chosen = showSave(windowRef, {
    title: 'Save Download',
    message: `Choose where to save “${filename}”.`,
    buttonLabel: 'Save',
    defaultPath
  })
  if (!chosen) {
    return null
  }
  return chosen
}

export function chooseDownloadPath(
  item: DownloadItem,
  directory: string,
  candidate: string,
  prompt: DownloadPrompt,
  webContents: WebContents
): string | null {
  if (prompt === 'never') {
    return candidate
  }
  const windowRef = presentMainWindow()
  const filename = item.getFilename()
  if (prompt === 'saveAs') {
    return askSavePath(windowRef, candidate, filename)
  }
  const uniqueName = path.basename(candidate)
  const detail = promptDetail(item.getTotalBytes(), downloadSource(item, webContents), directory, uniqueName, filename)
  const choice = showMessageSync(windowRef, {
    type: 'question',
    title: 'Download',
    message: `Download “${filename}”?`,
    detail,
    buttons: ['Download', 'Cancel', 'Save As…'],
    defaultId: 0,
    cancelId: 1
  })
  if (choice === 0) {
    return candidate
  }
  if (choice === 2) {
    return askSavePath(windowRef, candidate, filename)
  }
  return null
}
