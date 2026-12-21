import { BrowserWindow, app } from 'electron'
import { z } from 'zod'
import { isPrivateProfileId, profileLabel } from '@/shared/common/profiles'
import type { FeatureContext } from '@/shared/main/feature'
import { showMessage } from '@/shared/main/dialogs'
import { t } from '@/shared/main/i18n'
import { getProfile } from '@/features/profiles/main'
import { getMainWindow, getSettings } from '@/features/shell/main'
import { HistoryRepo } from './store'
import { isRecordableUrl, type HistoryClearRange } from '../shared/types'

const HOUR_MS = 3600000

let repo: HistoryRepo | null = null
let unsubscribers: (() => void)[] = []
const tabEntries = new Map<string, { profileId: string; entryId: string; url: string }>()

function sinceForRange(range: HistoryClearRange, now: number): number | undefined {
  if (range === 'hour') {
    return now - HOUR_MS
  }
  if (range === 'today') {
    const start = new Date(now)
    start.setHours(0, 0, 0, 0)
    return start.getTime()
  }
  return undefined
}

function detailForRange(range: HistoryClearRange): string {
  if (range === 'hour') {
    return t("Pages visited in the last hour will be removed, along with matching address field suggestions. This can't be undone.")
  }
  if (range === 'today') {
    return t("Pages visited today will be removed, along with matching address field suggestions. This can't be undone.")
  }
  return t("All pages visited will be removed, along with matching address field suggestions. This can't be undone.")
}

function focusMainWindow(): void {
  const window = getMainWindow()
  if (!window || window.isDestroyed()) {
    return
  }
  if (window.isMinimized()) {
    window.restore()
  }
  window.show()
  window.focus()
}

export function registerHistory(ctx: FeatureContext): void {
  repo = new HistoryRepo(app.getPath('userData'), { saveDelayMs: 5000 })

  ctx.commands.register({
    id: 'history.query',
    title: 'Query history',
    category: 'Navigation',
    scope: 'any',
    schema: z.object({
      profileId: z.string().optional(),
      search: z.string().optional(),
      before: z.number().optional(),
      limit: z.number().int().min(1).max(500).optional()
    }),
    run: (args) => {
      if (!repo) {
        return { rows: [], nextBefore: null }
      }
      return repo.query(args)
    }
  })

  ctx.commands.register({
    id: 'history.delete',
    title: 'Remove from history',
    category: 'Navigation',
    scope: 'any',
    schema: z.object({ ids: z.array(z.string()) }),
    run: async (args) => {
      if (!repo) {
        return false
      }
      const removed = repo.delete(args.ids)
      for (const item of removed) {
        if (!repo.hasUrl(item.profileId, item.url)) {
          await ctx.commands.execute(
            'suggestions.forgetUrl',
            { profileId: item.profileId, url: item.url },
            { source: 'ui' }
          )
        }
      }
      repo.flush()
      return true
    }
  })

  ctx.commands.register({
    id: 'history.clear',
    title: 'Clear history',
    category: 'Navigation',
    scope: 'any',
    schema: z.object({
      range: z.enum(['hour', 'today', 'all']),
      profileId: z.string().optional()
    }),
    run: async (args) => {
      if (!repo) {
        return false
      }
      let targetLabel: string | null = null
      if (args.profileId) {
        const profile = getProfile(args.profileId)
        if (!profile) {
          return false
        }
        targetLabel = profileLabel(profile)
      }
      const parent = BrowserWindow.getFocusedWindow() ?? getMainWindow()
      const message = targetLabel
        ? t('Clear history for "{profile}"?', { profile: targetLabel })
        : t('Clear history for all profiles?')
      const answer = await showMessage(parent, {
        type: 'warning',
        buttons: [t('Clear'), t('Cancel')],
        defaultId: 1,
        cancelId: 1,
        message,
        detail: detailForRange(args.range)
      })
      if (answer.response !== 0) {
        return false
      }
      const since = sinceForRange(args.range, Date.now())
      repo.clear(args.profileId, since)
      const suggestionArgs: { profileId?: string; since?: number } = {}
      if (args.profileId) {
        suggestionArgs.profileId = args.profileId
      }
      if (since !== undefined) {
        suggestionArgs.since = since
      }
      await ctx.commands.execute('suggestions.clear', suggestionArgs, { source: 'ui' })
      repo.flush()
      return true
    }
  })

  ctx.commands.register({
    id: 'history.open',
    title: 'Open history entry',
    category: 'Navigation',
    scope: 'any',
    schema: z.object({
      url: z.string(),
      profileId: z.string()
    }),
    run: async (args) => {
      const result = await ctx.commands.execute(
        'navigation.openInSpace',
        { url: args.url, profileId: args.profileId },
        { source: 'ui' }
      )
      focusMainWindow()
      return result.ok ? result.result : null
    }
  })
}

export function startHistory(ctx: FeatureContext): void {
  repo?.load(Date.now())

  unsubscribers.push(
    ctx.events.on('tab.navigated', (payload) => {
      if (!repo || getSettings().historyEnabled === false) {
        return
      }
      const data = payload as {
        tabId?: string
        profileId?: string
        url?: string
        title?: string
        isInPage?: boolean
        isRestore?: boolean
        isReload?: boolean
        isBackForward?: boolean
        isPrivate?: boolean
      }
      if (!data.tabId || !data.profileId || !data.url) {
        return
      }
      if (data.isPrivate || isPrivateProfileId(data.profileId)) {
        return
      }
      if (data.isRestore || data.isReload || data.isBackForward) {
        return
      }
      if (!isRecordableUrl(data.url)) {
        return
      }
      const entryId = repo.record(data.profileId, data.url, data.title ?? '', Date.now())
      tabEntries.set(data.tabId, { profileId: data.profileId, entryId, url: data.url })
    })
  )

  unsubscribers.push(
    ctx.events.on('tab.metadata-updated', (payload) => {
      if (!repo) {
        return
      }
      const data = payload as {
        tabId?: string
        profileId?: string
        url?: string
        title?: string
        favicon?: string
        isPrivate?: boolean
      }
      if (!data.tabId || !data.url) {
        return
      }
      if (data.isPrivate || isPrivateProfileId(data.profileId)) {
        return
      }
      const tracked = tabEntries.get(data.tabId)
      if (!tracked || tracked.url !== data.url) {
        return
      }
      if (data.title === undefined && data.favicon === undefined) {
        return
      }
      repo.updateMetadata(tracked.profileId, tracked.entryId, { title: data.title, favicon: data.favicon })
    })
  )

  unsubscribers.push(
    ctx.events.on('profile.deleted', (payload) => {
      const data = payload as { profileId?: string }
      if (data.profileId) {
        repo?.deleteProfile(data.profileId)
      }
    })
  )
}

export function stopHistory(): void {
  for (const unsubscribe of unsubscribers) {
    unsubscribe()
  }
  unsubscribers = []
  repo?.flush()
  tabEntries.clear()
}
