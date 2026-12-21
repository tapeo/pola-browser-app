import { app, BrowserWindow, powerMonitor } from 'electron'
import { z } from 'zod'
import { isPrivateProfileId, profileLabel } from '@/shared/common/profiles'
import type { FeatureContext } from '@/shared/main/feature'
import { showMessage } from '@/shared/main/dialogs'
import { t } from '@/shared/main/i18n'
import { getSettings, getMainWindow, isMainWindowClosing } from '@/features/shell/main'
import { getProfile } from '@/features/profiles/main'
import { getTabManager, getTabsSlice } from '@/features/tabs/main'
import { dayKey, hostKey } from './host'
import { MAX_FAVICON_LENGTH, StatisticsRepo } from './store'
import { Tracker } from './tracker'
import { buildSummary } from './summary'
import type { PendingStats } from '../shared/types'

const IDLE_LIMIT_SECONDS = 120
const SETTLE_INTERVAL_MS = 5000
const COMMIT_INTERVAL_MS = 60000

let repo: StatisticsRepo | null = null
let tracker: Tracker | null = null
let unsubscribers: (() => void)[] = []
let settleTimer: ReturnType<typeof setInterval> | null = null
let commitTimer: ReturnType<typeof setInterval> | null = null
let quitListener: (() => void) | null = null
let attachedWindow: BrowserWindow | null = null
let windowHandler: (() => void) | null = null
let pauseHandler: (() => void) | null = null
let resumeHandler: (() => void) | null = null

function currentSnapshot() {
  if (getSettings().statisticsEnabled === false) {
    return null
  }
  if (isMainWindowClosing()) {
    return null
  }
  const window = getMainWindow()
  if (!window || window.isDestroyed() || !window.isVisible() || window.isMinimized() || !window.isFocused()) {
    return null
  }
  const manager = getTabManager()
  const tabId = manager.getActiveTabId()
  if (!tabId) {
    return null
  }
  const record = getTabsSlice().tabs[tabId]
  if (!record || isPrivateProfileId(record.profileId)) {
    return null
  }
  const runtime = manager.getRuntime(tabId)
  if (!runtime.loaded || runtime.crashed) {
    return null
  }
  const host = hostKey(record.url)
  if (!host) {
    return null
  }
  const idle = powerMonitor.getSystemIdleTime()
  if (idle >= IDLE_LIMIT_SECONDS && !runtime.audible) {
    return null
  }
  return { counting: true, profileId: record.profileId, host }
}

function collectFavicons(): Record<string, Record<string, string>> {
  const result: Record<string, Record<string, string>> = {}
  const tabs = getTabsSlice().tabs
  for (const record of Object.values(tabs)) {
    if (isPrivateProfileId(record.profileId)) {
      continue
    }
    const host = hostKey(record.url)
    const favicon = record.favicon
    if (!host || !favicon || favicon.length > MAX_FAVICON_LENGTH || !favicon.startsWith('data:image/')) {
      continue
    }
    let profileFavicons = result[record.profileId]
    if (!profileFavicons) {
      profileFavicons = {}
      result[record.profileId] = profileFavicons
    }
    if (!profileFavicons[host]) {
      profileFavicons[host] = favicon
    }
  }
  return result
}

function settleNow(): void {
  tracker?.settle()
}

function commitPending(): void {
  if (!repo || !tracker) {
    return
  }
  const pending: PendingStats = tracker.drain()
  if (Object.keys(pending).length === 0) {
    return
  }
  repo.commit(pending, collectFavicons(), dayKey(new Date()))
}

function settleAndCommit(): void {
  settleNow()
  commitPending()
}

function detachWindowListeners(): void {
  if (attachedWindow && !attachedWindow.isDestroyed() && windowHandler) {
    attachedWindow.removeListener('focus', windowHandler)
    attachedWindow.removeListener('blur', windowHandler)
    attachedWindow.removeListener('minimize', windowHandler)
    attachedWindow.removeListener('restore', windowHandler)
    attachedWindow.removeListener('show', windowHandler)
    attachedWindow.removeListener('hide', windowHandler)
  }
  attachedWindow = null
  windowHandler = null
}

function attachWindowListeners(): void {
  const window = getMainWindow()
  if (!window || window.isDestroyed() || window === attachedWindow) {
    return
  }
  detachWindowListeners()
  attachedWindow = window
  const handler = () => {
    settleNow()
    if (windowActiveForStats()) {
      startSettleTimer()
    } else {
      stopSettleTimer()
    }
  }
  windowHandler = handler
  window.on('focus', handler)
  window.on('blur', handler)
  window.on('minimize', handler)
  window.on('restore', handler)
  window.on('show', handler)
  window.on('hide', handler)
  window.once('closed', () => {
    attachedWindow = null
    windowHandler = null
  })
}

function removePowerListeners(): void {
  if (pauseHandler) {
    powerMonitor.removeListener('suspend', pauseHandler)
    powerMonitor.removeListener('lock-screen', pauseHandler)
    pauseHandler = null
  }
  if (resumeHandler) {
    powerMonitor.removeListener('resume', resumeHandler)
    powerMonitor.removeListener('unlock-screen', resumeHandler)
    resumeHandler = null
  }
}

function attachPowerListeners(): void {
  const pause = () => {
    settleNow()
    stopSettleTimer()
    tracker?.pause()
  }
  const resume = () => {
    settleNow()
    if (windowActiveForStats()) {
      startSettleTimer()
    }
  }
  pauseHandler = pause
  resumeHandler = resume
  powerMonitor.on('suspend', pause)
  powerMonitor.on('lock-screen', pause)
  powerMonitor.on('resume', resume)
  powerMonitor.on('unlock-screen', resume)
}

function finalize(): void {
  settleNow()
  commitPending()
  repo?.flush()
}

export function registerStatistics(ctx: FeatureContext): void {
  repo = new StatisticsRepo(app.getPath('userData'))

  ctx.commands.register({
    id: 'statistics.summary',
    title: 'Statistics summary',
    category: 'Navigation',
    schema: z.object({
      range: z.enum(['today', 'week', 'month']),
      profileId: z.string().optional()
    }),
    run: (args) => {
      settleAndCommit()
      const slice = repo?.get() ?? { byProfile: {} }
      return buildSummary(slice, args.range, args.profileId, new Date())
    }
  })

  ctx.commands.register({
    id: 'statistics.clear',
    title: 'Clear statistics',
    category: 'Navigation',
    scope: 'any',
    schema: z.object({ profileId: z.string().optional() }),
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
      let message = t('Clear statistics for all profiles?')
      if (targetLabel) {
        message = t('Clear statistics for "{profile}"?', { profile: targetLabel })
      }
      const answer = await showMessage(parent, {
        type: 'warning',
        buttons: [t('Clear'), t('Cancel')],
        defaultId: 1,
        cancelId: 1,
        message,
        detail: t("Time and visits recorded so far will be removed. This can't be undone.")
      })
      if (answer.response !== 0) {
        return false
      }
      settleAndCommit()
      repo.clear(args.profileId)
      repo.flush()
      return true
    }
  })
}

function windowActiveForStats(): boolean {
  const window = getMainWindow()
  return Boolean(window && !window.isDestroyed() && window.isVisible() && !window.isMinimized() && window.isFocused())
}

function startSettleTimer(): void {
  if (settleTimer) {
    return
  }
  settleTimer = setInterval(() => {
    settleNow()
    attachWindowListeners()
  }, SETTLE_INTERVAL_MS)
}

function stopSettleTimer(): void {
  if (settleTimer) {
    clearInterval(settleTimer)
    settleTimer = null
  }
}

export function startStatistics(ctx: FeatureContext): void {
  if (!repo) {
    repo = new StatisticsRepo(app.getPath('userData'))
  }
  repo.load(dayKey(new Date()))
  tracker = new Tracker({
    monotonicNow: () => performance.now(),
    today: () => dayKey(new Date()),
    snapshot: () => currentSnapshot()
  })

  unsubscribers.push(
    ctx.events.on('tab.activated', () => {
      setImmediate(() => {
        settleNow()
        attachWindowListeners()
      })
    })
  )
  unsubscribers.push(
    ctx.events.on('tab.navigated', (payload) => {
      const data = payload as {
        tabId?: string
        profileId?: string
        url?: string
        isInPage?: boolean
        isRestore?: boolean
        isReload?: boolean
        isBackForward?: boolean
        isPrivate?: boolean
      }
      if (data.tabId && getTabManager().getActiveTabId() === data.tabId) {
        settleNow()
      }
      if (getSettings().statisticsEnabled === false) {
        return
      }
      if (!data.profileId || !data.url) {
        return
      }
      if (data.isPrivate || isPrivateProfileId(data.profileId)) {
        return
      }
      if (data.isInPage || data.isRestore || data.isReload || data.isBackForward) {
        return
      }
      const host = hostKey(data.url)
      if (!host) {
        return
      }
      tracker?.addVisit(data.profileId, host)
    })
  )
  unsubscribers.push(
    ctx.events.on('settings.updated', (payload) => {
      const patch = payload as { statisticsEnabled?: boolean } | undefined
      if (patch && patch.statisticsEnabled !== undefined) {
        settleNow()
      }
    })
  )
  unsubscribers.push(
    ctx.events.on('profile.deleted', (payload) => {
      const data = payload as { profileId?: string }
      if (!data.profileId) {
        return
      }
      settleAndCommit()
      tracker?.deleteProfile(data.profileId)
      repo?.deleteProfile(data.profileId)
    })
  )

  attachWindowListeners()
  attachPowerListeners()
  startSettleTimer()
  commitTimer = setInterval(() => {
    commitPending()
  }, COMMIT_INTERVAL_MS)
  quitListener = () => finalize()
  app.on('before-quit', quitListener)
}

export function stopStatistics(): void {
  stopSettleTimer()
  if (commitTimer) {
    clearInterval(commitTimer)
    commitTimer = null
  }
  for (const unsubscribe of unsubscribers) {
    unsubscribe()
  }
  unsubscribers = []
  detachWindowListeners()
  removePowerListeners()
  if (quitListener) {
    app.removeListener('before-quit', quitListener)
    quitListener = null
  }
  finalize()
  tracker = null
  repo = null
}
