import { contextBridge, ipcRenderer } from 'electron'
import {
  PUSH_GET_CHANNEL,
  PUSH_PERMISSION_CHANNEL,
  PUSH_SUBSCRIBE_CHANNEL,
  PUSH_UNSUBSCRIBE_CHANNEL,
  WORKER_BADGE_CHANNEL,
  WORKER_CLOSE_CHANNEL,
  WORKER_DONE_CHANNEL,
  WORKER_EVENT_CHANNEL,
  WORKER_FOCUS_CHANNEL,
  WORKER_NOTIFICATIONS_CHANNEL,
  WORKER_OPEN_WINDOW_CHANNEL,
  WORKER_SHOW_CHANNEL
} from '../shared/channels?copy'
import type { WorkerEvent } from '../shared/contract'
import { dispatchWorkerEvent, type DispatchResult } from './dispatch'
import { installPushApis } from './push-shim?copy'
import type { PushBridge } from './push-shim'

// The `?copy` imports give this bundle its own copy of those modules: a sandboxed preload cannot
// load a chunk shared with the page preload.
// Service worker preload. Extension workers and any non-web worker are filtered out inside the
// main world code, where `location` exists.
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
  badge: (request) => {
    ipcRenderer.send(WORKER_BADGE_CHANNEL, request)
  },
  openWindow: (request) => ipcRenderer.invoke(WORKER_OPEN_WINDOW_CHANNEL, request),
  focus: (request) => ipcRenderer.invoke(WORKER_FOCUS_CHANNEL, request)
}

contextBridge.executeInMainWorld({
  func: installPushApis,
  args: [bridge, 'worker']
})

ipcRenderer.on(WORKER_EVENT_CHANNEL, (_event, message: WorkerEvent) => {
  contextBridge.executeInMainWorld({
    func: dispatchWorkerEvent,
    args: [
      message,
      (result: DispatchResult) => {
        ipcRenderer.send(WORKER_DONE_CHANNEL, { id: message.id, ok: Boolean(result && result.ok) })
      }
    ]
  })
})
