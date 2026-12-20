import type { BrowserWindow, BrowserWindowConstructorOptions } from 'electron'

export function isBackgroundWindows(): boolean {
  return process.env.POLA_E2E === '1' && process.env.POLA_E2E_WINDOWS === 'background'
}

export function backgroundWindowOptions(): Partial<BrowserWindowConstructorOptions> {
  if (!isBackgroundWindows()) {
    return {}
  }
  return {
    show: false,
    opacity: 0,
    hasShadow: false,
    skipTaskbar: true,
    fullscreenable: false
  }
}

export function presentWindow(window: BrowserWindow): void {
  if (isBackgroundWindows()) {
    window.showInactive()
    window.setIgnoreMouseEvents(true)
    return
  }
  window.show()
  window.focus()
}
