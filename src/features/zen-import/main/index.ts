import { BrowserWindow } from 'electron'
import { z } from 'zod'

import { platformCopy } from '@/shared/common/platform'
import { mainLocale, t } from '@/shared/main/i18n'
import type { FeatureContext } from '@/shared/main/feature'
import { showMessage } from '@/shared/main/dialogs'
import { getDefaultProfileId } from '@/features/profiles/main'
import { getMainWindow } from '@/features/shell/main'
import { getSpacesImportState, importSpaces } from '@/features/spaces/main'

import type { ZenRunResult, ZenScanResult } from '../shared/types'
import { buildZenImportPlan, type ZenImportPlan } from './zen-plan'
import { resolveZenProfile, scanZenProfiles, type ZenProfile } from './zen-profiles'
import { ZenSessionError, loadZenSession } from './zen-session'
import { zenImportDriver, zenImportPlatform } from './platform'

function zenNotFoundMessage(): string {
  return t('Zen Browser data was not found on {device}.', { device: platformCopy(zenImportPlatform, mainLocale()).deviceNoun })
}
const PROFILE_GONE = 'That Zen profile is no longer available. Check again and retry.'
const EMPTY_PROFILE = 'No spaces or tabs to import were found in this Zen profile.'

const scanSchema = z.object({ profileKey: z.string().optional() }).optional()
const runSchema = z.object({ profileKey: z.string().optional() }).optional()

async function planFor(profile: ZenProfile): Promise<ZenImportPlan> {
  const session = await loadZenSession(profile.sessionFile)
  const existing = getSpacesImportState()
  return buildZenImportPlan(session, {
    spaceNames: existing.spaceNames,
    essentialUrls: existing.essentialUrls,
    profileId: getDefaultProfileId()
  })
}

async function scan(profileKey?: string): Promise<ZenScanResult> {
  if (!zenImportDriver.isSupported()) {
    return { found: false }
  }
  const found = scanZenProfiles(zenImportDriver.dataDir())
  if (found.profiles.length === 0) {
    if (profileKey) {
      return { found: true, error: t(PROFILE_GONE) }
    }
    return { found: false }
  }
  const profile = resolveZenProfile(found, profileKey)
  if (!profile) {
    return { found: true, error: t(PROFILE_GONE) }
  }
  let plan: ZenImportPlan
  try {
    plan = await planFor(profile)
  } catch (error) {
    if (error instanceof ZenSessionError) {
      return { found: true, error: t(error.message as never) }
    }
    throw error
  }
  if (plan.counts.spaces === 0 || plan.counts.tabs === 0) {
    return { found: true, error: t(EMPTY_PROFILE) }
  }
  return {
    found: true,
    profiles: found.profiles.map((item) => ({ key: item.key, name: item.name })),
    selectedKey: profile.key,
    counts: plan.counts
  }
}

function countLabel(count: number, singular: 'space' | 'folder' | 'tab', plural: 'spaces' | 'folders' | 'tabs'): string {
  if (count === 1) {
    return t('{count} ' + singular, { count } as never)
  }
  return t('{count} ' + plural, { count } as never)
}

async function run(profileKey?: string): Promise<ZenRunResult> {
  const found = scanZenProfiles(zenImportDriver.dataDir())
  if (found.profiles.length === 0) {
    throw new Error(zenNotFoundMessage())
  }
  const profile = resolveZenProfile(found, profileKey)
  if (!profile) {
    throw new Error(t(PROFILE_GONE))
  }
  let plan: ZenImportPlan
  try {
    plan = await planFor(profile)
  } catch (error) {
    if (error instanceof ZenSessionError) {
      throw new Error(t(error.message as never))
    }
    throw error
  }
  if (plan.counts.spaces === 0 || plan.counts.tabs === 0) {
    throw new Error(t(EMPTY_PROFILE))
  }
  const counts = plan.counts
  const window = BrowserWindow.getFocusedWindow() ?? getMainWindow()
  const answer = await showMessage(window, {
    type: 'question',
    message: t('Import {spaces} from Zen Browser?', { spaces: countLabel(counts.spaces, 'space', 'spaces') }),
    detail: t('Pola will add {folders} and {tabs} as new spaces. Your current spaces stay as they are. Tabs load only when you open them. Importing again adds the spaces again.', { folders: countLabel(counts.folders, 'folder', 'folders'), tabs: countLabel(counts.tabs, 'tab', 'tabs') }),
    buttons: [t('Import'), t('Cancel')],
    defaultId: 0,
    cancelId: 1
  })
  if (answer.response !== 0) {
    return { status: 'cancelled' }
  }
  importSpaces(plan)
  return { status: 'imported', counts, skipped: plan.skipped }
}

export async function scanZenImport(profileKey?: string): Promise<ZenScanResult> {
  return scan(profileKey)
}

export async function runZenImport(profileKey?: string): Promise<ZenRunResult> {
  return run(profileKey)
}

export function registerZenImport(ctx: FeatureContext): void {
  ctx.commands.register({
    id: 'zenImport.scan',
    title: 'Check Zen Browser data',
    category: 'Import',
    scope: 'any',
    schema: scanSchema,
    run: (args) => scan(args?.profileKey)
  })
  ctx.commands.register({
    id: 'zenImport.run',
    title: 'Import from Zen Browser',
    category: 'Import',
    scope: 'any',
    schema: runSchema,
    run: (args) => run(args?.profileKey)
  })
}
