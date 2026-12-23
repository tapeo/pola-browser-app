import { describe, expect, it, vi } from 'vitest'
import type { FeatureContext } from '@/shared/main/feature'
import {
  getSiteProfiles,
  pruneSiteProfiles,
  registerSiteProfiles,
  removeSiteProfile,
  setSiteProfile,
  siteProfileFor
} from './site-profiles'

vi.mock('@/shared/main/i18n', () => ({ t: (key: string) => key }))

function setup(profiles: Set<string>): { rules: Record<string, string> } {
  const slice: { rules: Record<string, string> } = { rules: {} }
  const ctx = {
    store: {
      register: () => ({
        get: () => slice,
        update: (mutate: (draft: typeof slice) => void) => mutate(slice)
      })
    },
    commands: { register: () => undefined },
    ui: { notify: () => undefined }
  } as unknown as FeatureContext
  registerSiteProfiles(ctx, (profileId) => profiles.has(profileId))
  return slice
}

describe('site profiles', () => {
  it('matches the exact host of a web address', () => {
    setup(new Set(['work']))
    setSiteProfile('mail.example.com', 'work')
    expect(siteProfileFor('https://www.mail.example.com/inbox')).toBe('work')
    expect(siteProfileFor('https://example.com/')).toBeNull()
    expect(siteProfileFor('about:blank')).toBeNull()
    removeSiteProfile('mail.example.com')
    expect(siteProfileFor('https://mail.example.com/')).toBeNull()
  })

  it('refuses a rule for an unknown profile', () => {
    setup(new Set())
    expect(() => setSiteProfile('example.com', 'gone')).toThrow('Profile not found')
  })

  it('ignores and then drops the rules of a deleted profile', () => {
    const profiles = new Set(['work', 'home'])
    const slice = setup(profiles)
    setSiteProfile('example.com', 'work')
    setSiteProfile('example.org', 'home')
    profiles.delete('work')
    expect(getSiteProfiles()).toEqual({ 'example.org': 'home' })
    pruneSiteProfiles()
    expect(slice.rules).toEqual({ 'example.org': 'home' })
  })
})
