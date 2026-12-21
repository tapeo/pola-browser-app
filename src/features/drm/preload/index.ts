import { contextBridge, ipcRenderer } from 'electron'
import type { CommandResult, UiEvent, ViewState } from '@/shared/common/types'
import {
  DRM_REQUEST_CHANNEL,
  UNSUPPORTED_KEY_SYSTEM_PREFIXES,
  isDrmWarningUrl,
  isWebUrl,
  type DrmKeySystemRequest
} from '../shared/contract'
import { installDrmShim } from './shim'
import { drmPreloadPlatform } from './platform'

function currentHref(): string {
  if (typeof location === 'undefined') {
    return ''
  }
  return location.href
}

function exposeWarningBridge(): void {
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
    platform: drmPreloadPlatform
  })
}

function reportKeySystemRequest(request: DrmKeySystemRequest): void {
  ipcRenderer.send(DRM_REQUEST_CHANNEL, request)
}

const href = currentHref()

if (isDrmWarningUrl(href)) {
  exposeWarningBridge()
} else if (isWebUrl(href)) {
  contextBridge.executeInMainWorld({
    func: installDrmShim,
    args: [[...UNSUPPORTED_KEY_SYSTEM_PREFIXES], reportKeySystemRequest]
  })
}
