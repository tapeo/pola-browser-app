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
  PROGRESS_NOTIFY_INTERVAL_MS,
  RECHECK_INTERVAL_MS,
  RETRY_BASE_DELAY_MS,
  RETRY_MAX_DELAY_MS,
  UPDATE_TEMP_DIR
} from '../shared/constants'
import type { UpdateManifest } from '../shared/manifest'
import { resolveUpdaterCapability } from './capability'
import { resolveUpdaterConfig } from './config'
import { downloadToFile } from './download'
import { UpdaterError } from './errors'
import { checkForUpdate, type FetchLike } from './feed'
import { updaterDriver } from './platform'
import type { UpdateInstaller } from './squirrel'
import { UpdaterRepo } from './store'

export const DEBUG_UPDATER_STATES = [
  'idle',
  'up_to_date',
  'available',
  'downloading',
  'verifying',
  'installing',
  'ready',
  'incompatible_os',
  'error',
  'not_in_applications',
  'self_built',
  'reset'
] as const

export type DebugUpdaterState = (typeof DEBUG_UPDATER_STATES)[number]

let ctx: FeatureContext | null = null
let repo: UpdaterRepo | null = null
let stagingDir = ''
let capability: UpdaterCapability = 'dev_build'
let capabilityOverride: UpdaterCapability | null = null
let status: UpdaterStatus = 'idle'
let release: UpdaterReleaseView | null = null
let currentManifest: UpdateManifest | null = null
let progress: number | null = null
let bytesDownloaded = 0
let totalBytes = 0
let errorMessage: string | null = null
let dismissedVersion: string | null = null

let testFetch: FetchLike | null = null
let testInstaller: UpdateInstaller | null = null
let platformInstaller: UpdateInstaller | null = null
let quitPreparer: (() => Promise<void>) | null = null

let checkPromise: Promise<UpdaterView> | null = null
let downloadPromise: Promise<UpdaterView> | null = null
let downloadController: AbortController | null = null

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
    autoDownload: stored?.autoDownload ?? true,
    release: release ? { ...release, notes: [...release.notes] } : null,
    progress,
    bytesDownloaded,
    totalBytes,
    lastCheckedAt: stored?.lastCheckedAt ?? null,
    skippedVersion: stored?.skippedVersion ?? null,
    dismissedVersion,
    downloadPageUrl: DOWNLOAD_PAGE_URL,
    errorMessage
  }
}

async function refreshCapability(): Promise<void> {
  const next = await resolveUpdaterCapability(capabilityOverride)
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
  currentManifest = null
  progress = null
  bytesDownloaded = 0
  totalBytes = 0
  errorMessage = null
  dismissedVersion = null
  testFetch = null
  testInstaller = null
  platformInstaller = null
  quitPreparer = null
  checkPromise = null
  downloadPromise = null
  downloadController = null
  backoffMs = 0
  const userData = app.getPath('userData')
  stagingDir = path.join(userData, UPDATE_TEMP_DIR)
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
  if (checkPromise) {
    return checkPromise
  }
  checkPromise = runCheck(interactive).finally(() => {
    checkPromise = null
  })
  return checkPromise
}

async function runCheck(interactive: boolean): Promise<UpdaterView> {
  if (interactive) {
    void ctx?.commands.execute('shell.openSettings', { section: 'about' }, { source: 'updater' })
  }
  if (capability !== 'ready') {
    notify()
    return buildUpdaterView()
  }
  errorMessage = null
  status = 'checking'
  notify()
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
      platform: updaterDriver.platform
    })
    backoffMs = 0
    touchLastChecked()
    if (outcome.kind === 'up_to_date') {
      status = 'up_to_date'
      release = null
      currentManifest = null
      progress = null
      bytesDownloaded = 0
      totalBytes = 0
      notify()
      return buildUpdaterView()
    }
    if (outcome.kind === 'incompatible_os') {
      currentManifest = outcome.manifest
      release = toReleaseView(outcome.manifest)
      status = 'incompatible_os'
      notify()
      return buildUpdaterView()
    }
    if (!interactive && repo?.stored().skippedVersion === outcome.manifest.version) {
      status = 'up_to_date'
      release = null
      currentManifest = null
      notify()
      return buildUpdaterView()
    }
    currentManifest = outcome.manifest
    release = toReleaseView(outcome.manifest)
    status = 'available'
    notify()
    if (repo?.stored().autoDownload) {
      void startDownload().catch(() => undefined)
    }
    return buildUpdaterView()
  } catch (error) {
    const message = messageOf(error)
    if (interactive) {
      errorMessage = message
      status = 'error'
      notify()
    } else {
      ctx?.log(`updater: background check failed: ${message}`)
      errorMessage = null
      if (status === 'checking') {
        status = release ? 'available' : 'idle'
      }
      backoffMs = backoffMs === 0 ? RETRY_BASE_DELAY_MS : Math.min(backoffMs * 2, RETRY_MAX_DELAY_MS)
      notify()
    }
    return buildUpdaterView()
  }
}

function currentInstaller(): UpdateInstaller {
  if (testInstaller) {
    return testInstaller
  }
  if (!platformInstaller) {
    platformInstaller = updaterDriver.createInstaller()
  }
  return platformInstaller
}

export function startDownload(): Promise<UpdaterView> {
  if (downloadPromise) {
    return downloadPromise
  }
  downloadPromise = runDownload().finally(() => {
    downloadPromise = null
  })
  return downloadPromise
}

async function runDownload(): Promise<UpdaterView> {
  if (!currentManifest || !release) {
    throw new UpdaterError('no_update')
  }
  if (capability !== 'ready') {
    throw new UpdaterError('not_ready')
  }
  const manifest = currentManifest
  const activeRelease = release
  status = 'downloading'
  progress = 0
  bytesDownloaded = 0
  totalBytes = manifest.artifact.size
  errorMessage = null
  notify()
  downloadController = new AbortController()
  const controller = downloadController
  const artifactPath = path.join(stagingDir, updaterDriver.stagingFileName(manifest.version, manifest.artifact.url))
  let lastNotify = 0
  let lastPercent = -1
  try {
    fs.mkdirSync(stagingDir, { recursive: true })
    await downloadToFile({
      url: manifest.artifact.url,
      destPath: artifactPath,
      stagingDir,
      expectedSha256: manifest.artifact.sha256,
      expectedSize: manifest.artifact.size,
      fetchImpl: currentFetch(),
      signal: controller.signal,
      onProgress: (bytes, total) => {
        bytesDownloaded = bytes
        totalBytes = total
        const percent = total > 0 ? Math.min(100, Math.floor((bytes / total) * 100)) : 0
        progress = percent
        const now = Date.now()
        if (now - lastNotify >= PROGRESS_NOTIFY_INTERVAL_MS || percent !== lastPercent) {
          lastNotify = now
          lastPercent = percent
          notify()
        }
      }
    })
    if (downloadController === controller) {
      downloadController = null
    }
    status = 'verifying'
    progress = 100
    notify()
    status = 'installing'
    notify()
    await currentInstaller().install(artifactPath, activeRelease)
    status = 'ready'
    progress = null
    notify()
    return buildUpdaterView()
  } catch (error) {
    if (downloadController === controller) {
      downloadController = null
    }
    if (error instanceof UpdaterError && error.code === 'cancelled') {
      status = 'available'
      progress = null
      bytesDownloaded = 0
      totalBytes = manifest.artifact.size
      errorMessage = null
    } else {
      const message = messageOf(error)
      status = 'error'
      progress = null
      errorMessage = message
      ctx?.log(`updater: download failed: ${message}`)
    }
    notify()
    return buildUpdaterView()
  }
}

export function cancelDownload(): UpdaterView {
  downloadController?.abort()
  return buildUpdaterView()
}

export async function installAndRestart(): Promise<boolean> {
  if (status !== 'ready') {
    throw new UpdaterError('no_installer')
  }
  const target = currentInstaller()
  if (quitPreparer) {
    await quitPreparer()
  }
  target.quitAndInstall()
  return true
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
    currentManifest = null
    progress = null
    errorMessage = null
  }
  notify()
  return buildUpdaterView()
}

export function setUpdaterSettings(patch: { autoCheck?: boolean; autoDownload?: boolean }): UpdaterView {
  repo?.update((draft) => {
    if (patch.autoCheck !== undefined) {
      draft.autoCheck = patch.autoCheck
    }
    if (patch.autoDownload !== undefined) {
      draft.autoDownload = patch.autoDownload
    }
  })
  repo?.flush()
  notify()
  return buildUpdaterView()
}

export async function openDownloadPage(): Promise<boolean> {
  await shell.openExternal(release?.downloadPageUrl ?? DOWNLOAD_PAGE_URL)
  return true
}

export async function openReleaseNotes(): Promise<boolean> {
  await shell.openExternal(release?.notesUrl ?? release?.downloadPageUrl ?? DOWNLOAD_PAGE_URL)
  return true
}

function debugRelease(version = '1.0.2'): UpdaterReleaseView {
  return {
    version,
    releasedAt: new Date().toISOString(),
    minMacOS: '13.0',
    notes: [t('Built-in automatic updates'), t('Faster tab restoration on startup')],
    notesUrl: 'https://polabrowser.com/changelog',
    downloadPageUrl: DOWNLOAD_PAGE_URL
  }
}

export function debugSetState(state: DebugUpdaterState): UpdaterView {
  if (state === 'reset') {
    capabilityOverride = null
    release = null
    currentManifest = null
    status = 'idle'
    progress = null
    bytesDownloaded = 0
    totalBytes = 0
    errorMessage = null
    dismissedVersion = null
    void refreshCapability()
    notify()
    return buildUpdaterView()
  }
  if (state === 'not_in_applications' || state === 'self_built') {
    capabilityOverride = state
    capability = state
    notify()
    return buildUpdaterView()
  }
  capabilityOverride = 'ready'
  capability = 'ready'
  errorMessage = null
  progress = null
  bytesDownloaded = 0
  totalBytes = 0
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
    if (state === 'downloading') {
      progress = 42
      totalBytes = 126450120
      bytesDownloaded = Math.round(totalBytes * 0.42)
    } else if (state === 'verifying') {
      progress = 100
    }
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
    await refreshCapability()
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
    fs.rmSync(stagingDir, { recursive: true, force: true })
  } catch {
    // best effort cleanup of previous staging files
  }
  void refreshCapability()
  clearTimers()
  initialTimer = setTimeout(() => {
    initialTimer = null
    void runBackgroundCheck()
  }, INITIAL_CHECK_DELAY_MS)
}

export function stopEngine(): void {
  running = false
  clearTimers()
  if (downloadController) {
    downloadController.abort()
    downloadController = null
  }
  repo?.flush()
}

export function setUpdaterQuitPreparer(preparer: () => Promise<void>): void {
  quitPreparer = preparer
}

export function setUpdaterTransport(fetchImpl: FetchLike | null): void {
  testFetch = fetchImpl
}

export function setUpdaterInstallerStub(stub: UpdateInstaller | null): void {
  testInstaller = stub
}

export function setUpdaterCapabilityOverride(override: UpdaterCapability | null): void {
  capabilityOverride = override
  if (override) {
    capability = override
    notify()
    return
  }
  void refreshCapability().then(() => notify())
}

export function clearUpdaterTestState(): void {
  testFetch = null
  testInstaller = null
  capabilityOverride = null
  dismissedVersion = null
  void refreshCapability().then(() => notify())
}
