import { t } from '@/shared/main/i18n'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { app, shell } from 'electron'
import type { FeatureContext } from '@/shared/main/feature'
import type {
  UpdaterCapability,
  UpdaterReleaseView,
  UpdaterStatus,
  UpdaterView
} from '@/shared/common/types'
import {
  DOWNLOAD_PAGE_URL,
  INITIAL_CHECK_DELAY_MS,
  LEGACY_STAGING_DIR,
  RECHECK_INTERVAL_MS,
  RETRY_BASE_DELAY_MS,
  RETRY_MAX_DELAY_MS
} from '../shared/constants'
import type { UpdateManifest } from '../shared/manifest'
import { resolveUpdaterCapability } from './capability'
import { resolveUpdaterConfig } from './config'
import { checkForUpdate, type FetchLike } from './feed'
import { updaterPlatform } from './platform'
import { UpdaterRepo } from './store'

export const DEBUG_UPDATER_STATES = [
  'idle',
  'up_to_date',
  'available',
  'incompatible_os',
  'error',
  'self_built',
  'reset'
] as const

export type DebugUpdaterState = (typeof DEBUG_UPDATER_STATES)[number]

let ctx: FeatureContext | null = null
let repo: UpdaterRepo | null = null
let capability: UpdaterCapability = 'dev_build'
let capabilityOverride: UpdaterCapability | null = null
let status: UpdaterStatus = 'idle'
let release: UpdaterReleaseView | null = null
let errorMessage: string | null = null
let dismissedVersion: string | null = null

let testFetch: FetchLike | null = null

let checkPromise: Promise<UpdaterView> | null = null

let initialTimer: ReturnType<typeof setTimeout> | null = null
let recheckTimer: ReturnType<typeof setTimeout> | null = null
let running = false
let backoffMs = 0

function notify(): void {
  ctx?.ui.notify()
}

function currentFetch(): FetchLike {
  return testFetch ?? globalThis.fetch
}

function currentVersion(): string {
  return ctx?.version ?? app.getVersion()
}

function allowEnvOverride(): boolean {
  return !app.isPackaged || process.env.POLA_E2E === '1'
}

function currentConfig() {
  return resolveUpdaterConfig(process.env, allowEnvOverride())
}

function systemVersion(): string {
  try {
    return process.getSystemVersion()
  } catch {
    return os.release()
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function toReleaseView(manifest: UpdateManifest): UpdaterReleaseView {
  return {
    version: manifest.version,
    releasedAt: manifest.releasedAt,
    minMacOS: manifest.minMacOS ?? '',
    ...(manifest.minWindows ? { minWindows: manifest.minWindows } : {}),
    ...(manifest.minLinux ? { minLinux: manifest.minLinux } : {}),
    notes: [...manifest.notes],
    notesUrl: manifest.notesUrl ?? null,
    downloadPageUrl: manifest.downloadPageUrl ?? null
  }
}

export function buildUpdaterView(): UpdaterView {
  const stored = repo?.stored()
  return {
    capability,
    status,
    currentVersion: currentVersion(),
    autoCheck: stored?.autoCheck ?? true,
    release: release ? { ...release, notes: [...release.notes] } : null,
    lastCheckedAt: stored?.lastCheckedAt ?? null,
    skippedVersion: stored?.skippedVersion ?? null,
    dismissedVersion,
    errorMessage
  }
}

function refreshCapability(): void {
  const next = resolveUpdaterCapability(capabilityOverride)
  if (next !== capability) {
    capability = next
    notify()
  }
}

function touchLastChecked(): void {
  if (!repo) {
    return
  }
  const now = Date.now()
  repo.update((draft) => {
    draft.lastCheckedAt = now
  })
}

export function setupEngine(featureCtx: FeatureContext): void {
  ctx = featureCtx
  clearTimers()
  running = false
  capability = 'dev_build'
  capabilityOverride = null
  status = 'idle'
  release = null
  errorMessage = null
  dismissedVersion = null
  testFetch = null
  checkPromise = null
  backoffMs = 0
  const userData = app.getPath('userData')
  repo = new UpdaterRepo(userData)
  repo.load()
  if (!repo.wasRestored()) {
    repo.update((draft) => {
      draft.channel = 'stable'
    })
    repo.flush()
  }
  const config = currentConfig()
  ctx.log(
    `updater: feed ${config.feedUrl ? 'configured' : 'missing'}, key ${config.publicKey ? 'configured' : 'missing'}`
  )
}

export function checkForUpdates(options?: { interactive?: boolean }): Promise<UpdaterView> {
  const interactive = options?.interactive === true
  // Before joining a running check: a background one would not open Settings.
  if (interactive) {
    void ctx?.commands.execute('shell.openSettings', { section: 'about' }, { source: 'updater' })
  }
  if (checkPromise) {
    return checkPromise
  }
  checkPromise = runCheck(interactive).finally(() => {
    checkPromise = null
  })
  return checkPromise
}

async function runCheck(interactive: boolean): Promise<UpdaterView> {
  if (capability !== 'ready') {
    notify()
    return buildUpdaterView()
  }
  if (interactive) {
    errorMessage = null
    status = 'checking'
    notify()
  }
  const config = currentConfig()
  try {
    const outcome = await checkForUpdate({
      feedUrl: config.feedUrl,
      publicKey: config.publicKey,
      currentVersion: currentVersion(),
      currentBuildVersion: config.buildVersion,
      systemVersion: systemVersion(),
      rolloutBucket: repo?.stored().rolloutBucket ?? 0,
      fetchImpl: currentFetch(),
      platform: updaterPlatform
    })
    backoffMs = 0
    errorMessage = null
    touchLastChecked()
    if (outcome.kind === 'up_to_date') {
      status = 'up_to_date'
      release = null
      notify()
      return buildUpdaterView()
    }
    if (outcome.kind === 'incompatible_os') {
      release = toReleaseView(outcome.manifest)
      status = 'incompatible_os'
      notify()
      return buildUpdaterView()
    }
    if (!interactive && repo?.stored().skippedVersion === outcome.manifest.version) {
      status = 'up_to_date'
      release = null
      notify()
      return buildUpdaterView()
    }
    release = toReleaseView(outcome.manifest)
    status = 'available'
    notify()
    return buildUpdaterView()
  } catch (error) {
    const message = messageOf(error)
    if (interactive) {
      errorMessage = message
      status = 'error'
      notify()
    } else {
      ctx?.log(`updater: background check failed: ${message}`)
      backoffMs = backoffMs === 0 ? RETRY_BASE_DELAY_MS : Math.min(backoffMs * 2, RETRY_MAX_DELAY_MS)
      notify()
    }
    return buildUpdaterView()
  }
}

export function dismissNotice(): UpdaterView {
  dismissedVersion = release?.version ?? null
  notify()
  return buildUpdaterView()
}

export function skipVersion(version: string): UpdaterView {
  repo?.update((draft) => {
    draft.skippedVersion = version
  })
  repo?.flush()
  if (release?.version === version && (status === 'available' || status === 'incompatible_os')) {
    status = 'up_to_date'
    release = null
    errorMessage = null
  }
  notify()
  return buildUpdaterView()
}

export function setUpdaterSettings(patch: { autoCheck?: boolean }): UpdaterView {
  repo?.update((draft) => {
    if (patch.autoCheck !== undefined) {
      draft.autoCheck = patch.autoCheck
    }
  })
  repo?.flush()
  notify()
  return buildUpdaterView()
}

async function openPage(url: string): Promise<boolean> {
  const result = await ctx?.commands.execute('tabs.create', { url }, { source: 'updater' })
  if (!result?.ok) {
    await shell.openExternal(url)
    return true
  }
  await ctx?.commands.execute('shell.closeSettings', undefined, { source: 'updater' })
  return true
}

export function openDownloadPage(): Promise<boolean> {
  return openPage(release?.downloadPageUrl ?? DOWNLOAD_PAGE_URL)
}

export function openReleaseNotes(): Promise<boolean> {
  return openPage(release?.notesUrl ?? release?.downloadPageUrl ?? DOWNLOAD_PAGE_URL)
}

function debugRelease(version = '1.0.2'): UpdaterReleaseView {
  return {
    version,
    releasedAt: new Date().toISOString(),
    minMacOS: '13.0',
    minLinux: '5.15',
    notes: [t('Notice when a new version is available'), t('Faster tab restoration on startup')],
    notesUrl: 'https://polabrowser.com/changelog',
    downloadPageUrl: DOWNLOAD_PAGE_URL
  }
}

export function debugSetState(state: DebugUpdaterState): UpdaterView {
  if (state === 'reset') {
    capabilityOverride = null
    release = null
    status = 'idle'
    errorMessage = null
    dismissedVersion = null
    refreshCapability()
    notify()
    return buildUpdaterView()
  }
  if (state === 'self_built') {
    capabilityOverride = state
    capability = state
    notify()
    return buildUpdaterView()
  }
  capabilityOverride = 'ready'
  capability = 'ready'
  errorMessage = null
  dismissedVersion = null
  if (state === 'idle') {
    status = 'idle'
    release = null
  } else if (state === 'up_to_date') {
    status = 'up_to_date'
    release = null
  } else if (state === 'error') {
    status = 'error'
    release = null
    errorMessage = t('Pola could not reach the update server. Check the connection and try again.')
  } else {
    release = debugRelease()
    status = state
  }
  notify()
  return buildUpdaterView()
}

function clearTimers(): void {
  if (initialTimer) {
    clearTimeout(initialTimer)
    initialTimer = null
  }
  if (recheckTimer) {
    clearTimeout(recheckTimer)
    recheckTimer = null
  }
}

function scheduleNext(delay: number): void {
  if (!running) {
    return
  }
  if (recheckTimer) {
    clearTimeout(recheckTimer)
  }
  recheckTimer = setTimeout(() => {
    recheckTimer = null
    void runBackgroundCheck()
  }, delay)
}

async function runBackgroundCheck(): Promise<void> {
  if (!running) {
    return
  }
  if (repo?.stored().autoCheck === false) {
    scheduleNext(RECHECK_INTERVAL_MS)
    return
  }
  if (capability !== 'ready') {
    refreshCapability()
  }
  if (capability !== 'ready') {
    scheduleNext(RECHECK_INTERVAL_MS)
    return
  }
  await checkForUpdates({ interactive: false }).catch(() => undefined)
  if (!running) {
    return
  }
  scheduleNext(backoffMs > 0 ? backoffMs : RECHECK_INTERVAL_MS)
}

export function startEngine(featureCtx: FeatureContext): void {
  ctx = featureCtx
  running = true
  try {
    fs.rmSync(path.join(app.getPath('userData'), LEGACY_STAGING_DIR), { recursive: true, force: true })
  } catch {
    // best effort cleanup of previous staging files
  }
  refreshCapability()
  clearTimers()
  initialTimer = setTimeout(() => {
    initialTimer = null
    void runBackgroundCheck()
  }, INITIAL_CHECK_DELAY_MS)
}

export function stopEngine(): void {
  running = false
  clearTimers()
  repo?.flush()
}

export function setUpdaterTransport(fetchImpl: FetchLike | null): void {
  testFetch = fetchImpl
}

export function setUpdaterCapabilityOverride(override: UpdaterCapability | null): void {
  capabilityOverride = override
  if (override) {
    capability = override
    notify()
    return
  }
  refreshCapability()
  notify()
}

export function clearUpdaterTestState(): void {
  testFetch = null
  capabilityOverride = null
  dismissedVersion = null
  refreshCapability()
  notify()
}
