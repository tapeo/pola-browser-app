import path from 'node:path'

import { BrowserWindow } from 'electron'
import { z } from 'zod'

import type { FeatureContext } from '@/shared/main/feature'
import { showMessage } from '@/shared/main/dialogs'
import { getDefaultProfileId } from '@/features/profiles/main'
import { getMainWindow } from '@/features/shell/main'
import { getSpacesImportState, importSpaces, recoverImportedIcons } from '@/features/spaces/main'

import { ARC_EMPTY, ARC_PROFILE_GONE, ARC_UNREADABLE, arcNotFoundMessage } from '../shared/messages'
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
  if (loaded.status === 'failed') {
    return { result: { status: 'failed', error: ARC_UNREADABLE }, plan: null }
  }
  const names = loadArcProfileNames(path.join(dir, 'User Data', 'Local State'))
  const options = listArcProfiles(loaded.sidebar, names)
  if (options.length === 0) {
    return { result: { status: 'failed', error: ARC_EMPTY }, plan: null }
  }
  const profile = resolveArcProfile(options, profileKey)
  if (!profile) {
    return { result: { status: 'failed', error: ARC_PROFILE_GONE }, plan: null }
  }
  const existing = getSpacesImportState()
  const plan = buildArcImportPlan(loaded.sidebar, profile.key, {
    spaceNames: existing.spaceNames,
    essentialUrls: existing.essentialUrls,
    profileId: getDefaultProfileId(),
    now: Date.now()
  })
  if (plan.counts.tabs + plan.counts.favorites === 0) {
    return { result: { status: 'failed', error: ARC_EMPTY }, plan: null }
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
    return arcNotFoundMessage(arcImportPlatform)
  }
  if (result.status === 'failed') {
    return result.error
  }
  return ARC_EMPTY
}

function spaceCount(count: number): string {
  if (count === 1) {
    return 'space'
  }
  return 'spaces'
}

function folderCount(count: number): string {
  if (count === 1) {
    return 'folder'
  }
  return 'folders'
}

function tabCount(count: number): string {
  if (count === 1) {
    return 'tab'
  }
  return 'tabs'
}

function favoriteCount(count: number): string {
  if (count === 1) {
    return 'favorite'
  }
  return 'favorites'
}

function dialogDetail(plan: ArcImportPlan): string {
  const counts = plan.counts
  let detail = `Pola will add ${counts.folders} ${folderCount(counts.folders)} and ${counts.tabs} ${tabCount(counts.tabs)} as new spaces`
  if (counts.favorites > 0) {
    detail += `, and ${counts.favorites} ${favoriteCount(counts.favorites)} as Essentials`
  }
  detail += '.'
  if (plan.truncated > 0) {
    detail += ` Pola imports up to ${MAX_TABS_TEXT} tabs, so ${plan.truncated} more will be left out.`
  }
  detail += ' Today tabs are not imported. Your current spaces stay as they are. Tabs load only when you open them. Importing again adds the spaces again.'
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
    message: `Import ${counts.spaces} ${spaceCount(counts.spaces)} from Arc?`,
    detail: dialogDetail(plan),
    buttons: ['Import', 'Cancel'],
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
}
