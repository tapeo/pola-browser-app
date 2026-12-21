import path from 'node:path'

import { BrowserWindow, shell } from 'electron'
import { z } from 'zod'

import type { FeatureContext } from '@/shared/main/feature'
import { showMessage } from '@/shared/main/dialogs'
import { mainLocale, t } from '@/shared/main/i18n'
import { getDefaultProfileId } from '@/features/profiles/main'
import { getMainWindow } from '@/features/shell/main'
import { getSpacesImportState, importSpaces, recoverImportedIcons } from '@/features/spaces/main'

import { ARC_EMPTY, ARC_NO_ACCESS, ARC_PROFILE_GONE, ARC_UNREADABLE, arcNotFoundMessage } from '../shared/messages'
import type { ArcRunResult, ArcScanResult } from '../shared/types'
import { buildArcImportPlan, type ArcImportPlan } from './arc-plan'
import { listArcProfiles, loadArcProfileNames, resolveArcProfile } from './arc-profiles'
import { loadArcSidebar } from './arc-sidebar'
import { arcImportDriver, arcImportPlatform } from './platform'

interface Prepared {
  result: ArcScanResult
  plan: ArcImportPlan | null
}

const scanSchema = z.object({ profileKey: z.string().optional() }).optional()
const runSchema = z.object({ profileKey: z.string().optional() }).optional()
const MAX_TABS_TEXT = '2,000'

function prepare(profileKey?: string): Prepared {
  if (!arcImportDriver.isSupported()) {
    return { result: { status: 'missing' }, plan: null }
  }
  const dir = arcImportDriver.dataDir()
  const loaded = loadArcSidebar(path.join(dir, 'StorableSidebar.json'))
  if (loaded.status === 'missing') {
    return { result: { status: 'missing' }, plan: null }
  }
  if (loaded.status === 'denied' && arcImportDriver.accessSettingsUrl() !== '') {
    return { result: { status: 'denied' }, plan: null }
  }
  if (loaded.status !== 'ready') {
    return { result: { status: 'failed', error: t(ARC_UNREADABLE) }, plan: null }
  }
  const names = loadArcProfileNames(path.join(dir, 'User Data', 'Local State'))
  const options = listArcProfiles(loaded.sidebar, names)
  if (options.length === 0) {
    return { result: { status: 'failed', error: t(ARC_EMPTY) }, plan: null }
  }
  const profile = resolveArcProfile(options, profileKey)
  if (!profile) {
    return { result: { status: 'failed', error: t(ARC_PROFILE_GONE) }, plan: null }
  }
  const existing = getSpacesImportState()
  const plan = buildArcImportPlan(loaded.sidebar, profile.key, {
    spaceNames: existing.spaceNames,
    essentialUrls: existing.essentialUrls,
    profileId: getDefaultProfileId(),
    now: Date.now()
  })
  if (plan.counts.tabs + plan.counts.favorites === 0) {
    return { result: { status: 'failed', error: t(ARC_EMPTY) }, plan: null }
  }
  return {
    result: {
      status: 'ready',
      profiles: options,
      selectedKey: profile.key,
      counts: plan.counts,
      truncated: plan.truncated
    },
    plan
  }
}

function scan(profileKey?: string): ArcScanResult {
  return prepare(profileKey).result
}

function scanError(result: ArcScanResult): string {
  if (result.status === 'missing') {
    return arcNotFoundMessage(arcImportPlatform, mainLocale())
  }
  if (result.status === 'denied') {
    return t(ARC_NO_ACCESS)
  }
  if (result.status === 'failed') {
    return result.error
  }
  return t(ARC_EMPTY)
}

function countLabel(count: number, singular: string, plural: string): string {
  if (count === 1) {
    return t(`{count} ${singular}`, { count })
  }
  return t(`{count} ${plural}`, { count })
}

function dialogDetail(plan: ArcImportPlan): string {
  const counts = plan.counts
  let detail = t('Pola will add {folders} and {tabs} as new spaces', { folders: countLabel(counts.folders, 'folder', 'folders'), tabs: countLabel(counts.tabs, 'tab', 'tabs') })
  if (counts.favorites > 0) {
    detail += t(', and {favorites} as Essentials', { favorites: countLabel(counts.favorites, 'favorite', 'favorites') })
  }
  detail += '.'
  if (plan.truncated > 0) {
    detail += ' ' + t('Pola imports up to {limit} tabs, so {count} more will be left out.', { limit: MAX_TABS_TEXT, count: plan.truncated })
  }
  detail += t(' Today tabs are not imported. Your current spaces stay as they are. Tabs load only when you open them. Importing again adds the spaces again.')
  return detail
}

async function run(profileKey?: string): Promise<ArcRunResult> {
  const prepared = prepare(profileKey)
  const result = prepared.result
  const plan = prepared.plan
  if (result.status !== 'ready' || plan === null) {
    throw new Error(scanError(result))
  }
  const counts = plan.counts
  const window = BrowserWindow.getFocusedWindow() ?? getMainWindow()
  const answer = await showMessage(window, {
    type: 'question',
    message: t('Import {spaces} from Arc?', { spaces: countLabel(counts.spaces, 'space', 'spaces') }),
    detail: dialogDetail(plan),
    buttons: [t('Import'), t('Cancel')],
    defaultId: 0,
    cancelId: 1
  })
  if (answer.response !== 0) {
    return { status: 'cancelled' }
  }
  const imported = importSpaces(plan)
  recoverImportedIcons(imported.tabIds)
  return { status: 'imported', counts, skipped: plan.skipped, truncated: plan.truncated }
}

export async function scanArcImport(profileKey?: string): Promise<ArcScanResult> {
  return scan(profileKey)
}

export async function runArcImport(profileKey?: string): Promise<ArcRunResult> {
  return run(profileKey)
}

export async function openArcImportAccessSettings(): Promise<void> {
  await shell.openExternal(arcImportDriver.accessSettingsUrl())
}

export function registerArcImport(ctx: FeatureContext): void {
  ctx.commands.register({
    id: 'arcImport.scan',
    title: 'Check Arc data',
    category: 'Import',
    scope: 'any',
    schema: scanSchema,
    run: (args) => scan(args?.profileKey)
  })
  ctx.commands.register({
    id: 'arcImport.run',
    title: 'Import from Arc',
    category: 'Import',
    scope: 'any',
    schema: runSchema,
    run: (args) => run(args?.profileKey)
  })
  ctx.commands.register({
    id: 'arcImport.openAccessSettings',
    title: 'Open Files & Folders settings',
    category: 'Import',
    scope: 'any',
    schema: z.undefined(),
    run: async () => {
      await shell.openExternal(arcImportDriver.accessSettingsUrl())
      return true
    }
  })
}
