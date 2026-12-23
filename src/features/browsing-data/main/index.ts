import { BrowserWindow } from 'electron'
import { z } from 'zod'

import { isPrivateProfileId, profileLabel } from '@/shared/common/profiles'
import { registrableSite } from '@/shared/common/site'
import type { SiteSettingSectionView } from '@/shared/common/types'
import { showMessage } from '@/shared/main/dialogs'
import type { FeatureContext } from '@/shared/main/feature'
import { t } from '@/shared/main/i18n'
import type { SiteSettingsTarget } from '@/shared/main/site-settings'
import { getProfile, getSession } from '@/features/profiles/main'
import { getMainWindow } from '@/features/shell/main'

import { clearProfileData, clearSiteData } from './clear'
import type { ClearScope } from './selection'
import { reloadVisibleTabs, unloadBackgroundTabs } from './tabs'

const SITE_ACTION_ID = 'clear'

function dialogParent(): BrowserWindow | null {
  return BrowserWindow.getFocusedWindow() ?? getMainWindow()
}

async function confirmClear(message: string, detail: string): Promise<boolean> {
  const answer = await showMessage(dialogParent(), {
    type: 'warning',
    buttons: [t('Clear data'), t('Cancel')],
    defaultId: 1,
    cancelId: 1,
    message,
    detail
  })
  return answer.response === 0
}

async function clearAndReload(ctx: FeatureContext, scope: ClearScope, clear: () => Promise<void>): Promise<boolean> {
  const visibleTabs = unloadBackgroundTabs(scope)
  let cleared = true
  try {
    await clear()
  } catch (error) {
    cleared = false
    console.warn('[pola] clearing browsing data failed', error)
  }
  ctx.events.emit('browsing-data.cleared', scope)
  reloadVisibleTabs(visibleTabs)
  if (!cleared) {
    await showMessage(dialogParent(), {
      type: 'error',
      message: t('Could not clear all the data.'),
      detail: t('Some of it may still be there. Try again.')
    })
  }
  return cleared
}

async function clearProfile(ctx: FeatureContext, profileId: string): Promise<boolean> {
  const profile = getProfile(profileId)
  if (!profile || isPrivateProfileId(profileId)) {
    throw new Error(t('Profile not found'))
  }
  const confirmed = await confirmClear(
    t('Clear browsing data for "{profile}"?', { profile: profileLabel(profile) }),
    t('Cookies, cache and site data will be deleted. You will be signed out of sites and the open tabs of this profile will be reloaded or unloaded: unsaved text may be lost. History, passwords, permissions and extensions are kept.')
  )
  if (!confirmed) {
    return false
  }
  const scope: ClearScope = { profileId, origin: null, site: null }
  return clearAndReload(ctx, scope, () => clearProfileData(getSession(profileId)))
}

async function clearSite(ctx: FeatureContext, target: SiteSettingsTarget): Promise<boolean> {
  const { profileId, origin, host } = target
  const site = registrableSite(target.url)
  if (!origin || !site) {
    return false
  }
  const confirmed = await confirmClear(
    t('Clear data for {host}?', { host }),
    t('You will be signed out of all sites on {site}. Data and cache saved by {host} will be deleted too. Open tabs of {site} will be reloaded or unloaded: unsaved text may be lost.', { site, host })
  )
  if (!confirmed) {
    return false
  }
  const scope: ClearScope = { profileId, origin, site }
  return clearAndReload(ctx, scope, () => clearSiteData(getSession(profileId), origin))
}

function siteSection(target: SiteSettingsTarget): SiteSettingSectionView | null {
  const site = registrableSite(target.url)
  if (!target.origin || !site) {
    return null
  }
  return {
    id: 'browsing-data',
    title: t('Site data'),
    rows: [
      {
        id: SITE_ACTION_ID,
        title: t('Cookies, storage and cache'),
        note: t('Cookies are cleared for all of {site}, storage and cache for {host} only.', { site, host: target.host }),
        kind: 'action',
        actionLabel: t('Clear data…')
      }
    ]
  }
}

export function registerBrowsingData(ctx: FeatureContext): void {
  ctx.siteSettings.register('browsing-data', {
    section: siteSection,
    run: async (target, optionId) => {
      if (optionId !== SITE_ACTION_ID) {
        return false
      }
      return clearSite(ctx, target)
    }
  })
  ctx.commands.register({
    id: 'browsingData.clearProfile',
    title: 'Clear browsing data',
    category: 'Profiles',
    scope: 'any',
    schema: z.object({ profileId: z.string() }),
    run: (args) => clearProfile(ctx, args.profileId)
  })
}
