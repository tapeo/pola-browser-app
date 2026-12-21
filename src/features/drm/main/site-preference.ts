import { getDomain } from 'tldts'
import { z } from 'zod'

import { isWebUrl } from '../shared/contract'

export const drmSitePreferenceSchema = z.object({
  sites: z.record(z.string(), z.record(z.string(), z.boolean()))
})

export type DrmSitePreference = z.infer<typeof drmSitePreferenceSchema>

export function createDefaultDrmSitePreference(): DrmSitePreference {
  return { sites: {} }
}

export function drmSiteKey(rawUrl: string): string | null {
  if (!isWebUrl(rawUrl)) {
    return null
  }
  let hostname = ''
  try {
    hostname = new URL(rawUrl).hostname.toLowerCase().replace(/\.$/, '')
  } catch {
    return null
  }
  if (hostname.length === 0) {
    return null
  }
  const domain = getDomain(hostname)
  if (domain) {
    return domain
  }
  return hostname
}

export function hasSiteException(state: DrmSitePreference, profileId: string, site: string): boolean {
  const byProfile = state.sites[profileId]
  if (!byProfile) {
    return false
  }
  return byProfile[site] === true
}

export function addSiteException(state: DrmSitePreference, profileId: string, site: string): void {
  if (!state.sites[profileId]) {
    state.sites[profileId] = {}
  }
  state.sites[profileId][site] = true
}

export function removeSiteException(state: DrmSitePreference, profileId: string, site: string): void {
  const byProfile = state.sites[profileId]
  if (!byProfile) {
    return
  }
  delete byProfile[site]
  if (Object.keys(byProfile).length === 0) {
    delete state.sites[profileId]
  }
}

export function removeProfileExceptions(state: DrmSitePreference, profileId: string): void {
  delete state.sites[profileId]
}
