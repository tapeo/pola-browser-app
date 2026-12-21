export const DRM_SCHEME = 'pola-drm'
export const DRM_WARNING_HOST = 'warning'
export const DRM_REQUEST_CHANNEL = 'pola:drm:request'
export const UNSUPPORTED_KEY_SYSTEM_PREFIXES = ['com.widevine.', 'com.microsoft.playready'] as const

export type UnsupportedKeySystemFamily = 'widevine' | 'playready'
export type DrmWarningReason = 'key-system' | 'domain'

export interface DrmWarningTarget {
  tabId: string
  url: string
  reason: DrmWarningReason
  keySystem: string
}

export interface DrmKeySystemRequest {
  keySystem: string
}

export function isWebUrl(raw: string): boolean {
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    return false
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false
  }
  return parsed.hostname.length > 0
}

export function keySystemFamily(keySystem: string): UnsupportedKeySystemFamily | null {
  const normalized = keySystem.trim().toLowerCase()
  if (normalized.startsWith(UNSUPPORTED_KEY_SYSTEM_PREFIXES[0])) {
    return 'widevine'
  }
  if (normalized === UNSUPPORTED_KEY_SYSTEM_PREFIXES[1] || normalized.startsWith(`${UNSUPPORTED_KEY_SYSTEM_PREFIXES[1]}.`)) {
    return 'playready'
  }
  return null
}

export function isUnsupportedKeySystem(keySystem: string): boolean {
  return keySystemFamily(keySystem) !== null
}

export function keySystemLabel(keySystem: string): string {
  const family = keySystemFamily(keySystem)
  if (family === 'widevine') {
    return 'Widevine'
  }
  if (family === 'playready') {
    return 'PlayReady'
  }
  return keySystem
}

export function warningKeySystemLabel(reason: DrmWarningReason, keySystem: string): string | null {
  if (reason !== 'key-system') {
    return null
  }
  return keySystemLabel(keySystem)
}

export function canContinueFromWarning(reason: DrmWarningReason): boolean {
  return reason === 'domain'
}

export function buildDrmWarningUrl(target: DrmWarningTarget): string {
  const url = new URL(`${DRM_SCHEME}://${DRM_WARNING_HOST}/`)
  url.searchParams.set('tabId', target.tabId)
  url.searchParams.set('url', target.url)
  url.searchParams.set('reason', target.reason)
  if (target.reason === 'key-system') {
    url.searchParams.set('keySystem', target.keySystem)
  }
  return url.toString()
}

export function parseDrmWarningUrl(raw: string): DrmWarningTarget | null {
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    return null
  }
  if (parsed.protocol !== `${DRM_SCHEME}:` || parsed.hostname !== DRM_WARNING_HOST) {
    return null
  }
  const originalUrl = parsed.searchParams.get('url') ?? ''
  if (!isWebUrl(originalUrl)) {
    return null
  }
  const reason = parsed.searchParams.get('reason')
  if (reason !== 'key-system' && reason !== 'domain') {
    return null
  }
  const tabId = (parsed.searchParams.get('tabId') ?? '').slice(0, 128)
  if (tabId.length === 0) {
    return null
  }
  if (reason === 'domain') {
    return { tabId, url: originalUrl, reason, keySystem: '' }
  }
  const keySystem = (parsed.searchParams.get('keySystem') ?? '').slice(0, 128)
  if (!isUnsupportedKeySystem(keySystem)) {
    return null
  }
  return { tabId, url: originalUrl, reason, keySystem }
}

export function isDrmWarningUrl(raw: string): boolean {
  return parseDrmWarningUrl(raw) !== null
}
