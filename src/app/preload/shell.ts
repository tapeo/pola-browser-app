import { contextBridge, ipcRenderer } from 'electron'
import { injectBrowserAction } from 'electron-chrome-extensions/browser-action'
import type { CommandResult, UiEvent, ViewState } from '@/shared/common/types'

injectBrowserAction()

let viewSubscribers = 0

contextBridge.exposeInMainWorld('pola', {
  invoke: (command: string, args?: unknown): Promise<CommandResult> =>
    ipcRenderer.invoke('pola:command', { command, args }) as Promise<CommandResult>,
  onView: (listener: (view: ViewState) => void): (() => void) => {
    const wrapped = (_event: unknown, view: ViewState) => {
      listener(view)
    }
    ipcRenderer.on('pola:view', wrapped)
    viewSubscribers += 1
    ipcRenderer.send('pola:view-ready')
    return () => {
      ipcRenderer.removeListener('pola:view', wrapped)
      viewSubscribers -= 1
      if (viewSubscribers === 0) {
        ipcRenderer.send('pola:view-unready')
      }
    }
  },
  onUi: (listener: (event: UiEvent) => void): (() => void) => {
    const wrapped = (_event: unknown, event: UiEvent) => {
      listener(event)
    }
    ipcRenderer.on('pola:ui', wrapped)
    return () => {
      ipcRenderer.removeListener('pola:ui', wrapped)
    }
  },
  platform: process.platform
})
