import { isThemeGalleryUrl, parseThemeLink } from '@/shared/common/theme-links'
import type { PermissionKey } from './rules'

interface RequestHints {
  mediaTypes?: unknown
  mediaType?: unknown
}

function asHints(details: unknown): RequestHints {
  if (!details || typeof details !== 'object') {
    return {}
  }
  return details as RequestHints
}

function requestMediaKeys(details: unknown): PermissionKey[] {
  const hints = asHints(details)
  const keys: PermissionKey[] = []
  if (Array.isArray(hints.mediaTypes)) {
    for (const item of hints.mediaTypes) {
      if (item === 'video' && !keys.includes('camera')) {
        keys.push('camera')
      }
      if (item === 'audio' && !keys.includes('microphone')) {
        keys.push('microphone')
      }
    }
  }
  if (keys.length === 0) {
    keys.push('camera', 'microphone')
  }
  return keys
}

function checkMediaKeys(details: unknown): PermissionKey[] {
  const hints = asHints(details)
  if (hints.mediaType === 'video') {
    return ['camera']
  }
  if (hints.mediaType === 'audio') {
    return ['microphone']
  }
  return ['camera', 'microphone']
}

function keysForNonMedia(permission: string): PermissionKey[] | null {
  if (permission === 'notifications') {
    return ['notifications']
  }
  if (permission === 'geolocation' || permission === 'geolocation-approximate') {
    return ['geolocation']
  }
  if (permission === 'clipboard-read') {
    return ['clipboard-read']
  }
  if (permission === 'display-capture') {
    return ['display-capture']
  }
  return null
}

export function keysForRequest(permission: string, details: unknown): PermissionKey[] | null {
  if (permission === 'media') {
    return requestMediaKeys(details)
  }
  return keysForNonMedia(permission)
}

export function keysForCheck(permission: string, details: unknown): PermissionKey[] | null {
  if (permission === 'media') {
    return checkMediaKeys(details)
  }
  return keysForNonMedia(permission)
}

export function mediaSystemDevices(keys: PermissionKey[]): ('camera' | 'microphone')[] {
  const devices: ('camera' | 'microphone')[] = []
  if (keys.includes('camera')) {
    devices.push('camera')
  }
  if (keys.includes('microphone')) {
    devices.push('microphone')
  }
  return devices
}

// A page asking to open an external app (permission 'openExternal'). Returns the theme id only for a pola://themes/<id>
// link requested by the main frame of the gallery site: any other page could otherwise push Settings in front of the user.
export function themeLinkFromExternalRequest(details: unknown): string | null {
  if (!details || typeof details !== 'object') {
    return null
  }
  const { externalURL, requestingUrl, isMainFrame } = details as { externalURL?: unknown; requestingUrl?: unknown; isMainFrame?: unknown }
  if (isMainFrame !== true || typeof externalURL !== 'string' || typeof requestingUrl !== 'string') {
    return null
  }
  if (!isThemeGalleryUrl(requestingUrl)) {
    return null
  }
  return parseThemeLink(externalURL)
}
