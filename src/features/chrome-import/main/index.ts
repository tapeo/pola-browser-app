import path from 'node:path'

import { app, BrowserWindow } from 'electron'
import { z } from 'zod'

import type { FeatureContext } from '@/shared/main/feature'
import { showMessage } from '@/shared/main/dialogs'
import { getDefaultProfileId } from '@/features/profiles/main'
import { getMainWindow } from '@/features/shell/main'
import { getSpacesImportState, importSpaces, recoverImportedIcons } from '@/features/spaces/main'

import {
  CHROME_EMPTY,
  CHROME_NOT_FOUND,
  CHROME_PROFILE_GONE,
  CHROME_UNREADABLE
} from '../shared/messages'
import type { ChromeRunResult, ChromeScanResult } from '../shared/types'
import { loadChromeBookmarks } from './chrome-bookmarks'
import { chromeFaviconFor, loadChromeIcons } from './chrome-icons'
import { buildChromeImportPlan, type ChromeImportPlan } from './chrome-plan'
import { chromeProfileOptions, resolveChromeProfile, scanChromeProfiles } from './chrome-profiles'

interface Prepared {
  result: ChromeScanResult
  plan: ChromeImportPlan | null
  profileDir: string | null
}

const scanSchema = z.object({ profileKey: z.string().optional() }).optional()
const runSchema = z.object({ profileKey: z.string().optional() }).optional()
const MAX_BOOKMARKS_TEXT = '2,000'

function chromeDir(): string {
  return path.join(app.getPath('appData'), 'Google', 'Chrome')
}

function prepare(profileKey?: string): Prepared {
  if (process.platform !== 'darwin') {
    return { result: { status: 'missing' }, plan: null, profileDir: null }
  }
  const scan = scanChromeProfiles(chromeDir())
  if (!scan.exists || (scan.profiles.length === 0 && !profileKey)) {
    return { result: { status: 'missing' }, plan: null, profileDir: null }
  }
  const profiles = chromeProfileOptions(scan)
  if (scan.profiles.length === 0) {
    return { result: { status: 'failed', error: CHROME_PROFILE_GONE }, plan: null, profileDir: null }
  }
  const profile = resolveChromeProfile(scan, profileKey)
  if (!profile) {
    return {
      result: {
        status: 'failed',
        error: CHROME_PROFILE_GONE,
        profiles,
        selectedKey: scan.defaultKey ?? ''
      },
      plan: null,
      profileDir: null
    }
  }
  const loaded = loadChromeBookmarks(profile.bookmarksFile)
  if (loaded.status !== 'ready') {
    return {
      result: { status: 'failed', error: CHROME_UNREADABLE, profiles, selectedKey: profile.key },
      plan: null,
      profileDir: null
    }
  }
  const existing = getSpacesImportState()
  const plan = buildChromeImportPlan(loaded.bookmarks, {
    spaceNames: existing.spaceNames,
    profileId: getDefaultProfileId(),
    now: Date.now(),
    profileName: profile.name,
    hasMultipleProfiles: scan.profiles.length > 1
  })
  if (plan.counts.bookmarks === 0) {
    return {
      result: { status: 'failed', error: CHROME_EMPTY, profiles, selectedKey: profile.key },
      plan: null,
      profileDir: null
    }
  }
  return {
    result: {
      status: 'ready',
      profiles,
      selectedKey: profile.key,
      counts: plan.counts,
      spaceName: plan.spaceName,
      truncated: plan.truncated
    },
    plan,
    profileDir: profile.dir
  }
}

function scan(profileKey?: string): ChromeScanResult {
  return prepare(profileKey).result
}

function scanError(result: ChromeScanResult): string {
  if (result.status === 'missing') {
    return CHROME_NOT_FOUND
  }
  if (result.status === 'failed') {
    return result.error
  }
  return CHROME_EMPTY
}

function bookmarkCount(count: number): string {
  if (count === 1) {
    return 'bookmark'
  }
  return 'bookmarks'
}

function folderCount(count: number): string {
  if (count === 1) {
    return 'folder'
  }
  return 'folders'
}

function dialogDetail(plan: ChromeImportPlan): string {
  const counts = plan.counts
  let detail = `Pola will add them as pinned tabs in a new space named “${plan.spaceName}”`
  if (counts.folders > 0) {
    detail += `, with ${counts.folders} ${folderCount(counts.folders)}`
  }
  detail += '.'
  if (plan.truncated > 0) {
    detail += ` Pola imports up to ${MAX_BOOKMARKS_TEXT} bookmarks, so ${plan.truncated} more will be left out.`
  }
  detail += ' Your current spaces stay as they are. Tabs load only when you open them. Importing again adds the space again.'
  return detail
}

async function run(profileKey?: string): Promise<ChromeRunResult> {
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
    message: `Import ${counts.bookmarks} ${bookmarkCount(counts.bookmarks)} from Chrome?`,
    detail: dialogDetail(plan),
    buttons: ['Import', 'Cancel'],
    defaultId: 0,
    cancelId: 1
  })
  if (answer.response !== 0) {
    return { status: 'cancelled' }
  }
  const favicons = loadChromeIcons(
    prepared.profileDir ?? '',
    plan.tabs.map((tab) => tab.url)
  )
  for (const tab of plan.tabs) {
    tab.favicon = chromeFaviconFor(favicons, tab.url)
  }
  const imported = importSpaces(plan)
  recoverImportedIcons(imported.tabIds)
  return {
    status: 'imported',
    counts,
    skipped: plan.skipped,
    truncated: plan.truncated,
    spaceName: plan.spaceName
  }
}

export async function scanChromeImport(profileKey?: string): Promise<ChromeScanResult> {
  return scan(profileKey)
}

export async function runChromeImport(profileKey?: string): Promise<ChromeRunResult> {
  return run(profileKey)
}

export function registerChromeImport(ctx: FeatureContext): void {
  ctx.commands.register({
    id: 'chromeImport.scan',
    title: 'Check Chrome bookmarks',
    category: 'Import',
    scope: 'any',
    schema: scanSchema,
    run: (args) => scan(args?.profileKey)
  })
  ctx.commands.register({
    id: 'chromeImport.run',
    title: 'Import from Chrome',
    category: 'Import',
    scope: 'any',
    schema: runSchema,
    run: (args) => run(args?.profileKey)
  })
}
