import { describe, expect, it } from 'vitest'

import {
  addSiteException,
  createDefaultDrmSitePreference,
  drmSitePreferenceSchema,
  drmSiteKey,
  hasSiteException,
  removeProfileExceptions,
  removeSiteException
} from './site-preference'

describe('drmSiteKey', () => {
  it('maps web urls to their registrable site', () => {
    expect(drmSiteKey('https://www.netflix.com/watch/123')).toBe('netflix.com')
    expect(drmSiteKey('https://netflix.com/')).toBe('netflix.com')
    expect(drmSiteKey('https://www.macrumors.com/2026/01/01/')).toBe('macrumors.com')
  })

  it('falls back to the host for IP addresses and local hosts', () => {
    expect(drmSiteKey('http://127.0.0.1:3000/drm')).toBe('127.0.0.1')
    expect(drmSiteKey('http://localhost:3000/drm')).toBe('localhost')
  })

  it('ignores internal and malformed urls', () => {
    expect(drmSiteKey('pola-drm://warning/?url=https%3A%2F%2Fwww.netflix.com')).toBeNull()
    expect(drmSiteKey('file:///tmp/netflix.com')).toBeNull()
    expect(drmSiteKey('')).toBeNull()
  })
})

describe('drm site preference state', () => {
  it('stores and reads site exceptions per profile', () => {
    const state = createDefaultDrmSitePreference()
    expect(hasSiteException(state, 'profile-1', 'netflix.com')).toBe(false)
    addSiteException(state, 'profile-1', 'netflix.com')
    expect(hasSiteException(state, 'profile-1', 'netflix.com')).toBe(true)
    expect(hasSiteException(state, 'profile-2', 'netflix.com')).toBe(false)
    expect(drmSitePreferenceSchema.parse(state)).toEqual({
      sites: { 'profile-1': { 'netflix.com': true } }
    })
  })

  it('removes one site exception and cleans up an empty profile', () => {
    const state = createDefaultDrmSitePreference()
    addSiteException(state, 'profile-1', 'netflix.com')
    addSiteException(state, 'profile-1', 'spotify.com')
    removeSiteException(state, 'profile-1', 'netflix.com')
    expect(hasSiteException(state, 'profile-1', 'netflix.com')).toBe(false)
    expect(hasSiteException(state, 'profile-1', 'spotify.com')).toBe(true)
    removeSiteException(state, 'profile-1', 'spotify.com')
    expect(state.sites).toEqual({})
  })

  it('removes all exceptions for a deleted profile', () => {
    const state = createDefaultDrmSitePreference()
    addSiteException(state, 'profile-1', 'netflix.com')
    addSiteException(state, 'profile-1', 'spotify.com')
    addSiteException(state, 'profile-2', 'netflix.com')
    removeProfileExceptions(state, 'profile-1')
    expect(hasSiteException(state, 'profile-1', 'netflix.com')).toBe(false)
    expect(hasSiteException(state, 'profile-2', 'netflix.com')).toBe(true)
  })
})
