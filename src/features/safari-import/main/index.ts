import os from 'node:os'
import path from 'node:path'

import { BrowserWindow, shell } from 'electron'
import { z } from 'zod'

import type { FeatureContext } from '@/shared/main/feature'
import { showMessage } from '@/shared/main/dialogs'
import { getDefaultProfileId } from '@/features/profiles/main'
import { getMainWindow } from '@/features/shell/main'
import { getSpacesImportState, importSpaces, recoverImportedIcons } from '@/features/spaces/main'

import { SAFARI_EMPTY, SAFARI_NO_ACCESS, SAFARI_NOT_FOUND, SAFARI_UNREADABLE } from '../shared/messages'
import type { SafariRunResult, SafariScanResult } from '../shared/types'
import { loadSafariBookmarks } from './safari-bookmarks'
import { loadSafariIcons } from './safari-icons'
import { buildSafariImportPlan, type SafariImportPlan } from './safari-plan'

const ACCESS_SETTINGS_URL = 'x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles'
const MAX_BOOKMARKS = 2000

interface Prepared {
  result: SafariScanResult
  plan: SafariImportPlan | null
}

function bookmarksPath(): string {
  return path.join(os.homedir(), 'Library', 'Safari', 'Bookmarks.plist')
}

function faviconCachePath(): string {
  return path.join(os.homedir(), 'Library', 'Safari', 'Favicon Cache')
}

async function prepare(): Promise<Prepared> {
  if (process.platform !== 'darwin') {
    return { result: { status: 'missing' }, plan: null }
  }
  const loaded = await loadSafariBookmarks(bookmarksPath())
  if (loaded.status !== 'ready') {
    if (loaded.status === 'failed') {
      return { result: { status: 'failed', error: SAFARI_UNREADABLE }, plan: null }
    }
    return { result: { status: loaded.status }, plan: null }
  }
  const existing = getSpacesImportState()
  const favicons = loadSafariIcons(faviconCachePath())
  const plan = buildSafariImportPlan(loaded.bookmarks, {
    spaceNames: existing.spaceNames,
    profileId: getDefaultProfileId(),
    now: Date.now(),
    favicons
  })
  if (plan.counts.bookmarks === 0) {
    return { result: { status: 'failed', error: SAFARI_EMPTY }, plan: null }
  }
  return {
    result: { status: 'ready', counts: plan.counts, spaceName: plan.spaceName, truncated: plan.truncated },
    plan
  }
}

async function scan(): Promise<SafariScanResult> {
  const prepared = await prepare()
  return prepared.result
}

function scanError(result: SafariScanResult): string {
  if (result.status === 'missing') {
    return SAFARI_NOT_FOUND
  }
  if (result.status === 'denied') {
    return SAFARI_NO_ACCESS
  }
  if (result.status === 'failed') {
    return result.error
  }
  return SAFARI_EMPTY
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

function dialogDetail(plan: SafariImportPlan): string {
  const counts = plan.counts
  let detail = `Pola will add them as pinned tabs in a new space named “${plan.spaceName}”`
  if (counts.folders > 0) {
    detail += `, with ${counts.folders} ${folderCount(counts.folders)}`
  }
  detail += '.'
  if (plan.truncated > 0) {
    detail += ` Pola imports up to ${MAX_BOOKMARKS.toLocaleString('en-US')} bookmarks, so ${plan.truncated} more will be left out.`
  }
  detail += ' Your current spaces stay as they are. Tabs load only when you open them. Importing again adds the space again.'
  return detail
}

async function run(): Promise<SafariRunResult> {
  const prepared = await prepare()
  const result = prepared.result
  const plan = prepared.plan
  if (result.status !== 'ready' || plan === null) {
    throw new Error(scanError(result))
  }
  const counts = plan.counts
  const window = BrowserWindow.getFocusedWindow() ?? getMainWindow()
  const answer = await showMessage(window, {
    type: 'question',
    message: `Import ${counts.bookmarks} ${bookmarkCount(counts.bookmarks)} from Safari?`,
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
  return { status: 'imported', counts, skipped: plan.skipped, truncated: plan.truncated, spaceName: plan.spaceName }
}

export async function scanSafariImport(): Promise<SafariScanResult> {
  return scan()
}

export async function runSafariImport(): Promise<SafariRunResult> {
  return run()
}

export async function openSafariImportAccessSettings(): Promise<void> {
  await shell.openExternal(ACCESS_SETTINGS_URL)
}

export function registerSafariImport(ctx: FeatureContext): void {
  ctx.commands.register({
    id: 'safariImport.scan',
    title: 'Check Safari bookmarks',
    category: 'Import',
    scope: 'any',
    schema: z.undefined(),
    run: () => scan()
  })
  ctx.commands.register({
    id: 'safariImport.run',
    title: 'Import from Safari',
    category: 'Import',
    scope: 'any',
    schema: z.undefined(),
    run: () => run()
  })
  ctx.commands.register({
    id: 'safariImport.openAccessSettings',
    title: 'Open Full Disk Access settings',
    category: 'Import',
    scope: 'any',
    schema: z.undefined(),
    run: async () => {
      await shell.openExternal(ACCESS_SETTINGS_URL)
      return true
    }
  })
}
