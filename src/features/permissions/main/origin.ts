import { urlOrigin } from '@/shared/common/url'

export interface PermissionOriginDetails {
  securityOrigin?: string
  requestingUrl?: string
  requestingOrigin?: string
}

export function resolvePermissionOrigin(
  details: PermissionOriginDetails | undefined,
  requestingOrigin?: string,
  fallbackUrl?: string
): string {
  const candidates = [
    details?.securityOrigin,
    details?.requestingUrl,
    requestingOrigin,
    details?.requestingOrigin,
    fallbackUrl
  ]
  for (const candidate of candidates) {
    if (typeof candidate !== 'string' || candidate.length === 0) {
      continue
    }
    const origin = urlOrigin(candidate)
    if (origin) {
      return origin
    }
  }
  return ''
}
