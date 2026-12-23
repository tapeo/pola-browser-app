import { contextBridge, ipcRenderer } from 'electron'
import {
  PUSH_GET_CHANNEL,
  PUSH_PERMISSION_CHANNEL,
  PUSH_SUBSCRIBE_CHANNEL,
  PUSH_UNSUBSCRIBE_CHANNEL,
  WORKER_CLOSE_CHANNEL,
  WORKER_NOTIFICATIONS_CHANNEL,
  WORKER_SHOW_CHANNEL
} from '../shared/channels'
import { installPushApis, type PushBridge } from './push-shim'

function isWebPage(): boolean {
  if (typeof location === 'undefined') {
    return false
  }
  return location.protocol === 'http:' || location.protocol === 'https:'
}

function unavailable(): Promise<never> {
  return Promise.reject(new Error('Not available in a page'))
}

const bridge: PushBridge = {
  subscribe: (request) => ipcRenderer.invoke(PUSH_SUBSCRIBE_CHANNEL, request),
  get: (request) => ipcRenderer.invoke(PUSH_GET_CHANNEL, request),
  unsubscribe: (request) => ipcRenderer.invoke(PUSH_UNSUBSCRIBE_CHANNEL, request),
  permission: () => ipcRenderer.invoke(PUSH_PERMISSION_CHANNEL),
  show: (request) => ipcRenderer.invoke(WORKER_SHOW_CHANNEL, request),
  notifications: (request) => ipcRenderer.invoke(WORKER_NOTIFICATIONS_CHANNEL, request),
  close: (request) => {
    void ipcRenderer.invoke(WORKER_CLOSE_CHANNEL, request)
  },
  badge: () => undefined,
  openWindow: unavailable,
  focus: unavailable
}

// Push belongs to the page's own service worker registrations, so only the main frame of a secure
// page gets it.
if (process.isMainFrame && isWebPage() && window.isSecureContext) {
  contextBridge.executeInMainWorld({
    func: installPushApis,
    args: [bridge, 'page']
  })
}
