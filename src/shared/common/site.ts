import { getDomain } from 'tldts'

import { isWebUrl } from './url'

export function registrableSite(url: string): string {
  if (!isWebUrl(url)) {
    return ''
  }
  const hostname = new URL(url).hostname.replace(/\.$/, '')
  return getDomain(hostname, { allowPrivateDomains: true }) ?? hostname
}
