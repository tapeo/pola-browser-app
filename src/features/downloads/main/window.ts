import { BrowserWindow } from 'electron'
import type { Rectangle } from 'electron'
import { presentWindow } from '@/shared/main/background-windows'
import { t } from '@/shared/main/i18n'
import { createAuxiliaryWindow } from '@/features/shell/main'
import type { AuxiliaryWindowOptions } from '@/features/shell/main'

let downloadsWindow: BrowserWindow | null = null
let lastBounds: Rectangle | null = null

export function openDownloadsWindow(): void {
  if (downloadsWindow && !downloadsWindow.isDestroyed()) {
    if (downloadsWindow.isMinimized()) {
      downloadsWindow.restore()
    }
    presentWindow(downloadsWindow)
    return
  }
  const options: AuxiliaryWindowOptions = {
    title: t('Downloads'),
    width: 520,
    height: 560,
    minWidth: 420,
    minHeight: 320,
    trafficLightPosition: { x: 18, y: 19 }
  }
  if (lastBounds) {
    options.width = lastBounds.width
    options.height = lastBounds.height
    options.x = lastBounds.x
    options.y = lastBounds.y
  }
  const window = createAuxiliaryWindow('downloads', options)
  downloadsWindow = window
  window.on('close', () => {
    if (!window.isDestroyed()) {
      lastBounds = window.getBounds()
    }
  })
  window.on('closed', () => {
    downloadsWindow = null
  })
}

export function toggleDownloadsWindow(): void {
  if (downloadsWindow && !downloadsWindow.isDestroyed() && BrowserWindow.getFocusedWindow() === downloadsWindow) {
    downloadsWindow.close()
    return
  }
  openDownloadsWindow()
}
