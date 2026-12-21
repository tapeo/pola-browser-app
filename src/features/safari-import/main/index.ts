import { BrowserWindow, shell } from 'electron'
import { z } from 'zod'

import type { FeatureContext } from '@/shared/main/feature'
import { showMessage } from '@/shared/main/dialogs'
import { mainLocale, t } from '@/shared/main/i18n'
import { getDefaultProfileId } from '@/features/profiles/main'
import { getMainWindow } from '@/features/shell/main'
import { getSpacesImportState, importSpaces, recoverImportedIcons } from '@/features/spaces/main'

import { SAFARI_EMPTY, SAFARI_NO_ACCESS, SAFARI_NOT_FOUND, SAFARI_UNREADABLE } from '../shared/messages'
import type { SafariRunResult, SafariScanResult } from '../shared/types'
import { loadSafariBookmarks } from './safari-bookmarks'
import { loadSafariIcons } from './safari-icons'
import { buildSafariImportPlan, type SafariImportPlan } from './safari-plan'
import { safariImportDriver } from './platform'

const MAX_BOOKMARKS = 2000

interface Prepared {
  result: SafariScanResult
  plan: SafariImportPlan | null
}

async function prepare(): Promise<Prepared> {
  if (!safariImportDriver.isSupported()) {
    return { result: { status: 'missing' }, plan: null }
  }
  const loaded = await loadSafariBookmarks(safariImportDriver.bookmarksPath())
  if (loaded.status !== 'ready') {
    if (loaded.status === 'failed') {
      return { result: { status: 'failed', error: t(SAFARI_UNREADABLE) }, plan: null }
    }
    return { result: { status: loaded.status }, plan: null }
  }
  const existing = getSpacesImportState()
  const favicons = loadSafariIcons(safariImportDriver.faviconCachePath())
  const plan = buildSafariImportPlan(loaded.bookmarks, {
    spaceNames: existing.spaceNames,
    profileId: getDefaultProfileId(),
    now: Date.now(),
    favicons
  })
  if (plan.counts.bookmarks === 0) {
    return { result: { status: 'failed', error: t(SAFARI_EMPTY) }, plan: null }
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
    return t(SAFARI_NOT_FOUND)
  }
  if (result.status === 'denied') {
    return t(SAFARI_NO_ACCESS)
  }
  if (result.status === 'failed') {
    return result.error
  }
  return t(SAFARI_EMPTY)
}

function countLabel(count: number, singular: string, plural: string): string {
  if (count === 1) {
    return t(`{count} ${singular}`, { count })
  }
  return t(`{count} ${plural}`, { count })
}

function dialogDetail(plan: SafariImportPlan): string {
  const counts = plan.counts
  let detail = t('Pola will add them as pinned tabs in a new space named “{space}”', { space: plan.spaceName })
  if (counts.folders > 0) {
    detail += t(', with {folders}', { folders: countLabel(counts.folders, 'folder', 'folders') })
  }
  detail += '.'
  if (plan.truncated > 0) {
    detail += ' ' + t('Pola imports up to {limit} bookmarks, so {count} more will be left out.', { limit: new Intl.NumberFormat(mainLocale()).format(MAX_BOOKMARKS), count: plan.truncated })
  }
  detail += t(' Your current spaces stay as they are. Tabs load only when you open them. Importing again adds the space again.')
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
    message: t('Import {bookmarks} from Safari?', { bookmarks: countLabel(counts.bookmarks, 'bookmark', 'bookmarks') }),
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
  return { status: 'imported', counts, skipped: plan.skipped, truncated: plan.truncated, spaceName: plan.spaceName }
}

export async function scanSafariImport(): Promise<SafariScanResult> {
  return scan()
}

export async function runSafariImport(): Promise<SafariRunResult> {
  return run()
}

export async function openSafariImportAccessSettings(): Promise<void> {
  await shell.openExternal(safariImportDriver.accessSettingsUrl())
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
      await shell.openExternal(safariImportDriver.accessSettingsUrl())
      return true
    }
  })
}
