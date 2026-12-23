import { contextBridge, ipcRenderer } from 'electron'
import {
  BADGE_CHANNEL,
  NOTIFICATION_CHANNEL,
  PERMISSION_STATE_CHANNEL,
  type BadgeMessage,
  type NotificationEvent,
  type NotificationPermissionState
} from '../shared/contract'
import { installNotificationShim } from './notification-shim'
import { installBadgeShim } from './shim'

function isWebPage(): boolean {
  if (typeof location === 'undefined') {
    return false
  }
  return location.protocol === 'http:' || location.protocol === 'https:'
}

function reportBadge(message: BadgeMessage): void {
  if (!message || typeof message !== 'object') {
    return
  }
  if (message.kind === 'clear') {
    ipcRenderer.send(BADGE_CHANNEL, { kind: 'clear' })
    return
  }
  let count: number | null = null
  if (typeof message.count === 'number') {
    count = message.count
  }
  ipcRenderer.send(BADGE_CHANNEL, { kind: 'set', count })
}

function reportNotification(event: NotificationEvent): void {
  if (!event || typeof event !== 'object') {
    return
  }
  if (event.kind === 'click') {
    ipcRenderer.send(NOTIFICATION_CHANNEL, { kind: 'click' })
    return
  }
  let tag = ''
  if (typeof event.tag === 'string') {
    tag = event.tag.slice(0, 200)
  }
  ipcRenderer.send(NOTIFICATION_CHANNEL, { kind: 'shown', tag })
}

function readPermissionState(): NotificationPermissionState {
  try {
    const value = ipcRenderer.sendSync(PERMISSION_STATE_CHANNEL) as unknown
    if (value === 'ask' || value === 'allow' || value === 'deny') {
      return value
    }
  } catch {
    return 'unknown'
  }
  return 'unknown'
}

// Badges and notifications belong to the page, so subframes (ads, embeds) never reach them.
if (process.isMainFrame && isWebPage()) {
  contextBridge.executeInMainWorld({
    func: installBadgeShim,
    args: [reportBadge]
  })
  // Notifications exist only in secure contexts.
  if (window.isSecureContext) {
    const state = readPermissionState()
    if (state !== 'unknown') {
      contextBridge.executeInMainWorld({
        func: installNotificationShim,
        args: [{ ask: state === 'ask' }, reportNotification]
      })
    }
  }
}
