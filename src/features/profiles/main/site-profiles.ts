import { z } from 'zod'
import { siteKey } from '@/shared/common/url'
import { t } from '@/shared/main/i18n'
import type { FeatureContext } from '@/shared/main/feature'

const siteProfilesSchema = z.object({ rules: z.record(z.string(), z.string()) })

interface SiteProfilesSlice {
  rules: Record<string, string>
}

interface SiteProfilesHandle {
  get(): SiteProfilesSlice
  update(mutate: (draft: SiteProfilesSlice) => void): void
}

let handle: SiteProfilesHandle | null = null
let notify: () => void = () => undefined
let profileExists: (profileId: string) => boolean = () => false

export function getSiteProfiles(): Record<string, string> {
  const rules = handle?.get().rules ?? {}
  return Object.fromEntries(Object.entries(rules).filter(([, profileId]) => profileExists(profileId)))
}

export function siteProfileFor(url: string): string | null {
  const host = siteKey(url)
  if (!host) {
    return null
  }
  return getSiteProfiles()[host] ?? null
}

export function setSiteProfile(host: string, profileId: string): void {
  if (!host || !profileExists(profileId)) {
    throw new Error(t('Profile not found'))
  }
  handle?.update((draft) => {
    draft.rules[host] = profileId
  })
  notify()
}

export function removeSiteProfile(host: string): void {
  handle?.update((draft) => {
    delete draft.rules[host]
  })
  notify()
}

export function pruneSiteProfiles(): void {
  const rules = handle?.get().rules ?? {}
  const orphans = Object.keys(rules).filter((host) => !profileExists(rules[host]))
  if (orphans.length === 0) {
    return
  }
  handle?.update((draft) => {
    for (const host of orphans) {
      delete draft.rules[host]
    }
  })
  notify()
}

export function registerSiteProfiles(ctx: FeatureContext, exists: (profileId: string) => boolean): void {
  profileExists = exists
  notify = () => ctx.ui.notify()
  handle = ctx.store.register<SiteProfilesSlice>('siteProfiles', {
    version: 1,
    schema: siteProfilesSchema,
    createDefault: () => ({ rules: {} })
  })
  ctx.commands.register({
    id: 'profiles.setSiteProfile',
    title: 'Assign site to profile',
    category: 'Profiles',
    scope: 'any',
    schema: z.object({ host: z.string().min(1), profileId: z.string() }),
    run: (args) => {
      setSiteProfile(args.host, args.profileId)
      return true
    }
  })
  ctx.commands.register({
    id: 'profiles.removeSiteProfile',
    title: 'Remove site assignment',
    category: 'Profiles',
    scope: 'any',
    schema: z.object({ host: z.string().min(1) }),
    run: (args) => {
      removeSiteProfile(args.host)
      return true
    }
  })
}
