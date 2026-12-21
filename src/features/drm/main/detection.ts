import { isUnsupportedKeySystem, isWebUrl, type DrmKeySystemRequest } from '../shared/contract'

export function parseDrmRequest(raw: unknown): DrmKeySystemRequest | null {
  if (!raw || typeof raw !== 'object') {
    return null
  }
  const candidate = raw as { keySystem?: unknown }
  if (typeof candidate.keySystem !== 'string') {
    return null
  }
  const keySystem = candidate.keySystem.trim()
  if (keySystem.length === 0 || keySystem.length > 128) {
    return null
  }
  if (!isUnsupportedKeySystem(keySystem)) {
    return null
  }
  return { keySystem }
}

export function resolveDrmRequest(raw: unknown, pageUrl: string): DrmKeySystemRequest | null {
  if (!isWebUrl(pageUrl)) {
    return null
  }
  return parseDrmRequest(raw)
}
