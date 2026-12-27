import fs from 'node:fs'
import path from 'node:path'
import { app, shell } from 'electron'
import { platformCopy } from '@/shared/common/platform'
import type { Settings, SyncStatus, SyncView } from '@/shared/common/types'
import { restartApp } from '@/shared/main/app-image'
import { showMessage } from '@/shared/main/dialogs'
import type { FeatureContext } from '@/shared/main/feature'
import { AUTH_TIMEOUT_MS, resolveSyncAuthUrl } from '../shared/config'
import { DRIVE_FILE_NAME, DRIVE_FOLDER_NAME, DRIVE_MIME } from '../shared/schema'
import { isSyncedSlice, repairReferences, sanitizeFiles } from '../shared/scope'
import { syncTextsFor } from '../shared/texts'
import { mainLocale, t } from '@/shared/main/i18n'
import type { SyncAccountInfo, SyncEnvelope, SyncFiles } from '../shared/types'
import { applyPending, stagePending } from './apply'
import { decideSync, type SyncMode } from './conflict'
import { DriveClient, DriveError, type DriveFileInfo } from './drive'
import {
  buildAuthUrl,
  createPkce,
  createState,
  exchangeCode,
  fetchUserInfo,
  isExpiringSoon,
  OAuthError,
  OAuthExpiredError,
  refreshAccessToken,
  revokeToken,
  type FetchLike,
  type TokenSet
} from './google-auth'
import { startCallbackServer } from './oauth-server'
import { forgetPassphrase as forgetCachedPassphrase, readPassphrase, storePassphrase } from './passphrase'
import { buildLocalEnvelope, decodeEnvelope, encodeEnvelope, type DecodeResult } from './payload'
import { syncPlatform } from './platform'
import { SyncRepo } from './store'
import { forgetTokens, isSecureStorageAvailable, readTokens, storeTokens } from './tokens'

const texts = (): ReturnType<typeof syncTextsFor> => syncTextsFor(syncPlatform, mainLocale())
function localDeviceLabel(): string {
  const noun = platformCopy(syncPlatform, mainLocale()).deviceNoun
  return noun[0].toUpperCase() + noun.slice(1)
}

const AUTO_START_DELAY_MS = 1500
const DEBOUNCE_MS = 3000
const QUIT_TIMEOUT_MS = 2000
const MIN_PASSPHRASE_LENGTH = 8

let ctx: FeatureContext | null = null
let repo: SyncRepo | null = null
let dir = ''
let freshInstall = false
let status: SyncStatus = 'disabled'
let errorMessage: string | null = null
let syncing = false
let queuedMode: SyncMode | null = null
let autoPaused = false
let testFetch: FetchLike | null = null
let testAuth: { signedIn: boolean; accessToken: string; profile: SyncAccountInfo } | null = null
let unsubscribeStore: (() => void) | null = null
let debounceTimer: ReturnType<typeof setTimeout> | null = null
let startTimer: ReturnType<typeof setTimeout> | null = null
let signInRunning = false
let legacyRemote = false

function notify(): void {
  ctx?.ui.notify()
}

function setStatus(next: SyncStatus, nextError?: string | null): void {
  status = next
  if (nextError !== undefined) {
    errorMessage = nextError
  }
  notify()
}

function currentFetch(): FetchLike {
  return testFetch ?? globalThis.fetch
}

function syncAuthUrl(): string {
  return resolveSyncAuthUrl(process.env, !app.isPackaged || process.env.POLA_E2E === '1')
}

function parseStoredTokens(): TokenSet | null {
  if (!repo) {
    return null
  }
  const plain = readTokens(repo.account().tokens)
  if (!plain) {
    return null
  }
  try {
    const parsed = JSON.parse(plain) as Partial<TokenSet>
    if (
      typeof parsed.accessToken !== 'string' ||
      typeof parsed.refreshToken !== 'string' ||
      typeof parsed.expiresAt !== 'number'
    ) {
      return null
    }
    return { accessToken: parsed.accessToken, refreshToken: parsed.refreshToken, expiresAt: parsed.expiresAt }
  } catch {
    return null
  }
}

function setTokens(tokens: TokenSet): void {
  const blob = storeTokens(JSON.stringify(tokens))
  repo?.updateAccount((draft) => {
    draft.tokens = blob
  })
}

function currentPassphrase(): string | null {
  if (!repo) {
    return null
  }
  const plain = readPassphrase(repo.settings().passphrase ?? null)
  if (!plain) {
    return null
  }
  return plain
}

function savePassphrase(plain: string): void {
  const blob = storePassphrase(plain)
  repo?.updateSettings((draft) => {
    draft.passphrase = blob
  })
}

function validateNewPassphrase(passphrase: string, confirmation: string): string {
  if (passphrase.length < MIN_PASSPHRASE_LENGTH) {
    throw new Error(texts().errors.passphraseTooShort)
  }
  if (passphrase !== confirmation) {
    throw new Error(texts().errors.passphraseMismatch)
  }
  return passphrase
}

function decodeFailureMessage(code: string): string {
  if (code === 'newer') {
    return texts().errors.newerVersion
  }
  if (code === 'wrongPassphrase') {
    return texts().errors.wrongPassphrase
  }
  if (code === 'passphraseRequired') {
    return texts().errors.passphraseRequired
  }
  return texts().errors.unreadable
}

function isSignedIn(): boolean {
  if (testAuth) {
    return testAuth.signedIn
  }
  return parseStoredTokens() !== null
}

function accountInfo(): SyncAccountInfo | null {
  if (testAuth) {
    return testAuth.signedIn ? testAuth.profile : null
  }
  if (!repo || !isSignedIn()) {
    return null
  }
  const account = repo.account()
  if (!account.name && !account.email) {
    return { name: 'Google Account', email: '', picture: '' }
  }
  return { name: account.name, email: account.email, picture: account.picture }
}

function expireSession(): void {
  if (testAuth) {
    testAuth.signedIn = false
    return
  }
  forgetTokens()
  repo?.updateAccount((draft) => {
    draft.tokens = null
    draft.name = ''
    draft.email = ''
    draft.picture = ''
  })
  repo?.updateSettings((draft) => {
    draft.enabled = false
  })
}

async function getAccessToken(forceRefresh: boolean): Promise<string | null> {
  if (testAuth) {
    return testAuth.signedIn ? testAuth.accessToken : null
  }
  const tokens = parseStoredTokens()
  if (!tokens) {
    return null
  }
  const now = Date.now()
  if (!forceRefresh && !isExpiringSoon(tokens.expiresAt, now)) {
    return tokens.accessToken
  }
  const authUrl = syncAuthUrl()
  if (!authUrl) {
    return forceRefresh ? null : tokens.accessToken
  }
  try {
    const refreshed = await refreshAccessToken({
      authUrl,
      refreshToken: tokens.refreshToken,
      now,
      fetchImpl: currentFetch()
    })
    setTokens(refreshed)
    return refreshed.accessToken
  } catch (error) {
    if (error instanceof OAuthExpiredError) {
      expireSession()
      return null
    }
    if (forceRefresh) {
      throw error
    }
    return tokens.accessToken
  }
}

function driveClient(): DriveClient {
  return new DriveClient({ fetchImpl: currentFetch(), getAccessToken })
}

function makeLocalEnvelope(): SyncEnvelope {
  if (!ctx || !repo) {
    throw new Error(t('Sync is not ready'))
  }
  ctx.store.flush()
  const settings = repo.settings()
  return buildLocalEnvelope({
    dir,
    listSlices: () => ctx!.store.listSlices(),
    readSlice: (name) => ctx!.store.readSlice(name),
    deviceId: settings.deviceId,
    deviceName: settings.deviceName,
    appVersion: ctx!.version,
    now: Date.now(),
    platform: syncPlatform
  })
}

function localCounts(): { spaces: number; tabs: number; profiles: number } {
  const profilesSlice = ctx?.store.readSlice('profiles')?.data as { profiles?: unknown[] } | undefined
  const tabsSlice = ctx?.store.readSlice('tabs')?.data as { tabs?: Record<string, unknown> } | undefined
  const spacesSlice = ctx?.store.readSlice('spaces')?.data as { spaces?: unknown[] } | undefined
  return {
    spaces: spacesSlice?.spaces?.length ?? 0,
    tabs: Object.keys(tabsSlice?.tabs ?? {}).length,
    profiles: profilesSlice?.profiles?.length ?? 0
  }
}

function errorToMessage(error: unknown): string {
  if (error instanceof OAuthExpiredError) {
    return texts().errors.expired
  }
  if (error instanceof OAuthError && error.code === 'auth_unavailable') {
    return texts().errors.authUnavailable
  }
  if (error instanceof DriveError && error.status === 401) {
    return texts().errors.notSignedIn
  }
  if (error instanceof Error) {
    if (error.name === 'TimeoutError' || error instanceof TypeError || error.message.includes('fetch failed')) {
      return texts().errors.network
    }
    return error.message
  }
  return texts().errors.network
}

function formatDate(timestamp: number): string {
  return `${new Date(timestamp).toISOString().slice(0, 16).replace('T', ' ')} UTC`
}

async function confirmDialog(copy: {
  title: string
  message: string
  detail: string
  cancel: string
  confirm: string
}): Promise<boolean> {
  const result = await showMessage(null, {
    type: 'question',
    title: copy.title,
    message: copy.message,
    detail: copy.detail,
    buttons: [copy.cancel, copy.confirm],
    defaultId: 0,
    cancelId: 0
  })
  return result.response === 1
}

async function conflictDialog(detail: string): Promise<'local' | 'remote' | 'cancel'> {
  const result = await showMessage(null, {
    type: 'question',
    title: texts().conflict.title,
    message: texts().conflict.message,
    detail,
    buttons: [texts().conflict.cancel, texts().conflict.local, texts().conflict.remote],
    defaultId: 0,
    cancelId: 0
  })
  if (result.response === 1) {
    return 'local'
  }
  if (result.response === 2) {
    return 'remote'
  }
  return 'cancel'
}

async function ensureFolder(drive: DriveClient): Promise<DriveFileInfo> {
  const existing = await drive.findFolder(DRIVE_FOLDER_NAME)
  if (existing) {
    if (repo && repo.settings().driveFolderId !== existing.id) {
      repo.updateSettings((draft) => {
        draft.driveFolderId = existing.id
      })
    }
    return existing
  }
  const created = await drive.createFolder(DRIVE_FOLDER_NAME)
  repo?.updateSettings((draft) => {
    draft.driveFolderId = created.id
  })
  return created
}

function recordUploadSuccess(
  folderId: string,
  uploaded: DriveFileInfo,
  contentHashValue: string
): void {
  repo?.updateSettings((draft) => {
    draft.driveFolderId = folderId
    draft.driveFileId = uploaded.id
    draft.lastKnownRemoteModifiedAt = uploaded.modifiedAt
    draft.lastKnownRemoteHash = contentHashValue
    draft.lastLocalHash = contentHashValue
    draft.lastSyncAt = Date.now()
    draft.lastSyncDeviceName = draft.deviceName
  })
  legacyRemote = false
  autoPaused = false
  setStatus('success', null)
}

function recordNoop(remoteFile: DriveFileInfo, remoteHash: string, localHash: string): void {
  repo?.updateSettings((draft) => {
    draft.driveFileId = remoteFile.id
    draft.lastKnownRemoteModifiedAt = remoteFile.modifiedAt
    draft.lastKnownRemoteHash = remoteHash
    if (localHash) {
      draft.lastLocalHash = localHash
    }
    draft.lastSyncAt = Date.now()
    draft.lastSyncDeviceName = draft.deviceName
  })
  autoPaused = false
  setStatus('success', null)
}

async function uploadLocal(
  drive: DriveClient,
  folderId: string,
  remoteFile: DriveFileInfo | null,
  envelope: SyncEnvelope
): Promise<void> {
  const passphrase = currentPassphrase()
  if (!passphrase) {
    throw new Error(texts().errors.passphraseRequired)
  }
  const bytes = encodeEnvelope(envelope, passphrase)
  const uploaded = remoteFile
    ? await drive.updateFile({ fileId: remoteFile.id, bytes, mimeType: DRIVE_MIME })
    : await drive.uploadFile({ name: DRIVE_FILE_NAME, folderId, bytes, mimeType: DRIVE_MIME })
  recordUploadSuccess(folderId, uploaded, envelope.contentHash)
}

async function downloadLocal(
  decoded: Extract<DecodeResult, { ok: true }>,
  remoteFile: DriveFileInfo
): Promise<void> {
  if (!ctx || !repo) {
    return
  }
  const localSettings = ctx.store.readSlice('settings')?.data as Settings | undefined
  const localDownloadDir = localSettings?.downloadDir ?? ''
  const repair = repairReferences(structuredClone(decoded.data), localDownloadDir, mainLocale())
  if (!repair.ok) {
    setStatus('error', repair.error)
    return
  }
  for (const warning of repair.warnings) {
    ctx.log(`sync: ${warning}`)
  }
  const files: SyncFiles = sanitizeFiles(decoded.envelope.files)
  stagePending(dir, {
    envelope: decoded.envelope,
    repaired: repair.data,
    files,
    registrations: ctx.store.listSlices(),
    remoteModifiedAt: remoteFile.modifiedAt,
    remoteHash: decoded.envelope.contentHash
  })
  repo.updateSettings((draft) => {
    draft.pendingApply = true
    draft.pendingRemoteModifiedAt = remoteFile.modifiedAt
    draft.pendingRemoteHash = decoded.envelope.contentHash
    draft.driveFileId = remoteFile.id
    draft.lastSyncAt = Date.now()
    draft.lastSyncDeviceName = draft.deviceName
  })
  repo.flush()
  ctx.store.flush()
  setStatus('success', null)
  restartApp()
}

async function handleConflict(
  decoded: Extract<DecodeResult, { ok: true }>,
  remoteFile: DriveFileInfo,
  localEnvelope: SyncEnvelope,
  noDialogs: boolean,
  legacy: boolean
): Promise<void> {
  autoPaused = true
  setStatus('conflict', null)
  if (noDialogs) {
    return
  }
  const local = localCounts()
  const remote = decoded.counts
  const fallbackRemoteDevice = t('another device')
  const device = decoded.envelope.deviceName || fallbackRemoteDevice
  const detailParts = [
    t('Remote copy from {date} ({device}).', { date: formatDate(remoteFile.modifiedAt), device }),
    t('Remote: {spaces} spaces, {tabs} tabs, {profiles} profiles', { spaces: remote.spaces, tabs: remote.tabs, profiles: remote.profiles }),
    `${localDeviceLabel()}: ${t('{spaces} spaces, {tabs} tabs, {profiles} profiles', { spaces: local.spaces, tabs: local.tabs, profiles: local.profiles })}`
  ]
  if (legacy) {
    detailParts.push(texts().legacyConflictDetail)
  }
  const choice = await conflictDialog(detailParts.join('\n'))
  if (choice === 'local') {
    if (legacy) {
      const proceed = await confirmDialog(texts().legacyConfirm)
      if (!proceed) {
        setStatus('idle', null)
        return
      }
    }
    const drive = driveClient()
    const folder = await ensureFolder(drive)
    await uploadLocal(drive, folder.id, remoteFile, localEnvelope)
    return
  }
  if (choice === 'remote') {
    await downloadLocal(decoded, remoteFile)
    return
  }
  setStatus('idle', null)
}

async function performSync(mode: SyncMode, noDialogs: boolean): Promise<void> {
  if (!ctx || !repo) {
    return
  }
  const passphrase = currentPassphrase()
  if (!passphrase) {
    setStatus('error', texts().errors.passphraseRequired)
    return
  }
  const settings = repo.settings()
  const drive = driveClient()
  const folder = await ensureFolder(drive)
  const remoteFile = await drive.findFile(DRIVE_FILE_NAME, folder.id)
  let decoded: Extract<DecodeResult, { ok: true }> | null = null
  if (remoteFile) {
    const bytes = await drive.downloadFile(remoteFile.id)
    const result = decodeEnvelope(bytes, ctx.store.listSlices(), { passphrase })
    if (!result.ok) {
      legacyRemote = false
      setStatus('error', decodeFailureMessage(result.code))
      return
    }
    decoded = result
    legacyRemote = result.legacy
  } else {
    legacyRemote = false
  }
  const localEnvelope = mode === 'download' ? null : makeLocalEnvelope()
  const action = decideSync({
    mode,
    remote:
      remoteFile && decoded
        ? { modifiedAt: remoteFile.modifiedAt, contentHash: decoded.envelope.contentHash }
        : null,
    lastKnownRemoteModifiedAt: settings.lastKnownRemoteModifiedAt,
    lastLocalHash: settings.lastLocalHash,
    localHash: localEnvelope?.contentHash ?? '',
    freshInstall
  })
  if (action === 'noop') {
    if (legacyRemote) {
      if (noDialogs) {
        setStatus('idle', null)
        return
      }
      if (!(await confirmDialog(texts().legacyConfirm))) {
        autoPaused = true
        setStatus('idle', null)
        return
      }
      await uploadLocal(drive, folder.id, remoteFile!, localEnvelope!)
      return
    }
    recordNoop(remoteFile!, decoded!.envelope.contentHash, localEnvelope?.contentHash ?? '')
    return
  }
  if (action === 'upload') {
    if (legacyRemote) {
      if (noDialogs) {
        setStatus('idle', null)
        return
      }
      if (!(await confirmDialog(texts().legacyConfirm))) {
        autoPaused = true
        setStatus('idle', null)
        return
      }
    }
    await uploadLocal(drive, folder.id, remoteFile, localEnvelope!)
    return
  }
  if (action === 'download') {
    await downloadLocal(decoded!, remoteFile!)
    return
  }
  if (action === 'conflict') {
    await handleConflict(decoded!, remoteFile!, localEnvelope!, noDialogs, legacyRemote)
    return
  }
  if (action === 'forceUpload') {
    if (!(await confirmDialog(texts().uploadConfirm))) {
      setStatus('idle', null)
      return
    }
    if (legacyRemote) {
      if (!(await confirmDialog(texts().legacyConfirm))) {
        setStatus('idle', null)
        return
      }
    }
    await uploadLocal(drive, folder.id, remoteFile, localEnvelope!)
    return
  }
  if (action === 'forceDownload') {
    if (!remoteFile || !decoded) {
      setStatus('error', texts().errors.noRemote)
      return
    }
    if (!(await confirmDialog(texts().downloadConfirm))) {
      setStatus('idle', null)
      return
    }
    await downloadLocal(decoded, remoteFile)
  }
}

export async function runSync(mode: SyncMode, options?: { noDialogs?: boolean }): Promise<void> {
  if (!ctx || !repo) {
    return
  }
  if (syncing) {
    queuedMode = mode
    return
  }
  if (mode === 'auto') {
    const settings = repo.settings()
    if (!settings.enabled || settings.pendingApply || autoPaused) {
      return
    }
  }
  if (!isSignedIn()) {
    if (mode === 'auto') {
      return
    }
    setStatus('error', texts().errors.notSignedIn)
    return
  }
  if (!currentPassphrase()) {
    setStatus('error', texts().errors.passphraseRequired)
    return
  }
  syncing = true
  setStatus('syncing', null)
  try {
    await performSync(mode, options?.noDialogs === true)
  } catch (error) {
    if (error instanceof OAuthExpiredError || (error instanceof DriveError && error.status === 401)) {
      const signedInAfter = isSignedIn()
      if (!signedInAfter) {
        setStatus('error', texts().errors.expired)
      } else {
        setStatus('error', errorToMessage(error))
      }
    } else {
      setStatus('error', errorToMessage(error))
    }
  } finally {
    syncing = false
    repo.flush()
    const next = queuedMode
    queuedMode = null
    if (next) {
      void runSync(next)
    }
  }
}

export function setEnabled(enabled: boolean): boolean {
  if (!ctx || !repo) {
    return false
  }
  if (enabled && !isSignedIn()) {
    setStatus('error', texts().errors.notSignedIn)
    return false
  }
  if (enabled && !currentPassphrase()) {
    setStatus('error', texts().errors.passphraseRequired)
    return false
  }
  repo.updateSettings((draft) => {
    draft.enabled = enabled
  })
  autoPaused = false
  errorMessage = null
  if (!enabled) {
    setStatus('disabled', null)
  } else {
    setStatus('idle', null)
    void runSync('auto')
  }
  return true
}

export async function signIn(): Promise<boolean> {
  if (!ctx || !repo || signInRunning) {
    return false
  }
  if (testAuth) {
    return true
  }
  const authUrl = syncAuthUrl()
  if (!authUrl) {
    setStatus('error', texts().notConfigured)
    return false
  }
  signInRunning = true
  let server: Awaited<ReturnType<typeof startCallbackServer>> | null = null
  try {
    const pkce = createPkce()
    const state = createState()
    server = await startCallbackServer()
    const signInUrl = buildAuthUrl({
      authUrl,
      redirectUri: server.redirectUri,
      codeChallenge: pkce.challenge,
      state
    })
    setStatus('syncing', null)
    void shell.openExternal(signInUrl)
    const callback = await server.waitForCallback(AUTH_TIMEOUT_MS)
    if (callback.error) {
      setStatus('error', callback.error === 'timeout' ? t('Google sign-in timed out.') : t('Google sign-in failed: {error}', { error: callback.error }))
      return false
    }
    if (!callback.state || callback.state !== state) {
      setStatus('error', t('Google sign-in failed: security validation error'))
      return false
    }
    if (!callback.code) {
      setStatus('error', t('Google sign-in failed: no authorization code received'))
      return false
    }
    const tokens = await exchangeCode({
      authUrl,
      code: callback.code,
      redirectUri: server.redirectUri,
      verifier: pkce.verifier,
      now: Date.now(),
      fetchImpl: currentFetch()
    })
    const profile = await fetchUserInfo(tokens.accessToken, currentFetch())
    setTokens(tokens)
    repo.updateAccount((draft) => {
      draft.name = profile.name
      draft.email = profile.email
      draft.picture = profile.picture
    })
    autoPaused = false
    setStatus(repo.settings().enabled ? 'idle' : 'disabled', null)
    repo.flush()
    return true
  } catch (error) {
    setStatus('error', errorToMessage(error))
    return false
  } finally {
    signInRunning = false
    server?.close()
  }
}

export async function signOut(): Promise<boolean> {
  if (!ctx || !repo) {
    return false
  }
  if (!(await confirmDialog(texts().signOutConfirm))) {
    return false
  }
  const tokens = parseStoredTokens()
  if (tokens?.refreshToken) {
    await revokeToken(tokens.refreshToken, currentFetch())
  }
  forgetTokens()
  if (testAuth) {
    testAuth = null
  }
  repo.clearAccount()
  repo.updateSettings((draft) => {
    draft.enabled = false
  })
  autoPaused = false
  status = 'disabled'
  errorMessage = null
  notify()
  repo.flush()
  return true
}

function scheduleDebounced(): void {
  if (debounceTimer) {
    clearTimeout(debounceTimer)
  }
  debounceTimer = setTimeout(() => {
    debounceTimer = null
    void runSync('auto')
  }, DEBOUNCE_MS)
}

export function buildSyncView(): SyncView {
  const settings = repo?.settings()
  const configured = Boolean(syncAuthUrl() || testAuth)
  return {
    configured,
    signedIn: isSignedIn(),
    account: accountInfo(),
    enabled: settings?.enabled ?? false,
    status,
    errorMessage,
    lastSyncAt: settings?.lastSyncAt ?? null,
    lastSyncDeviceName: settings?.lastSyncDeviceName ?? null,
    pendingRestart: settings?.pendingApply ?? false,
    encryptionReady: currentPassphrase() !== null,
    secureStorage: isSecureStorageAvailable(),
    legacyRemote
  }
}

export function setupEngine(featureCtx: FeatureContext): void {
  ctx = featureCtx
  dir = app.getPath('userData')
  repo = new SyncRepo(dir)
  repo.load()
  legacyRemote = false
  freshInstall = !fs.existsSync(path.join(dir, 'state.json'))
  const pending = applyPending(dir, featureCtx.store.listSlices(), syncPlatform)
  if (pending.status === 'applied') {
    repo.updateSettings((draft) => {
      draft.pendingApply = false
      draft.pendingRemoteModifiedAt = null
      draft.pendingRemoteHash = null
      if (pending.remoteModifiedAt !== null) {
        draft.lastKnownRemoteModifiedAt = pending.remoteModifiedAt
      }
      if (pending.remoteHash !== null) {
        draft.lastKnownRemoteHash = pending.remoteHash
        draft.lastLocalHash = pending.remoteHash
      }
      draft.lastSyncAt = Date.now()
    })
    repo.flush()
    featureCtx.log('sync: applied the staged Drive copy')
  } else if (pending.status === 'error') {
    repo.updateSettings((draft) => {
      draft.pendingApply = false
      draft.pendingRemoteModifiedAt = null
      draft.pendingRemoteHash = null
    })
    repo.flush()
    errorMessage = pending.message
    status = 'error'
  } else {
    const settings = repo.settings()
    if (settings.pendingApply) {
      repo.updateSettings((draft) => {
        draft.pendingApply = false
        draft.pendingRemoteModifiedAt = null
        draft.pendingRemoteHash = null
      })
      repo.flush()
    }
    status = 'disabled'
    if (settings.enabled && isSignedIn()) {
      if (currentPassphrase()) {
        status = 'idle'
      } else {
        status = 'error'
        errorMessage = texts().errors.passphraseRequired
      }
    }
  }
}

export function startEngine(featureCtx: FeatureContext): void {
  ctx = featureCtx
  if (!repo) {
    return
  }
  unsubscribeStore = featureCtx.store.onChange((name) => {
    if (!isSyncedSlice(name)) {
      return
    }
    if (!repo || !repo.settings().enabled || repo.settings().pendingApply) {
      return
    }
    scheduleDebounced()
  })
  const settings = repo.settings()
  if (settings.enabled && isSignedIn() && !settings.pendingApply) {
    startTimer = setTimeout(() => {
      startTimer = null
      void runSync('auto')
    }, AUTO_START_DELAY_MS)
  }
  setStatus(status, errorMessage)
}

export function stopEngine(): void {
  if (debounceTimer) {
    clearTimeout(debounceTimer)
    debounceTimer = null
  }
  if (startTimer) {
    clearTimeout(startTimer)
    startTimer = null
  }
  unsubscribeStore?.()
  unsubscribeStore = null
  repo?.flush()
}

export async function flushBeforeQuit(): Promise<void> {
  if (debounceTimer) {
    clearTimeout(debounceTimer)
    debounceTimer = null
  }
  if (!ctx || !repo) {
    return
  }
  const settings = repo.settings()
  if (settings.enabled && !settings.pendingApply && !autoPaused && isSignedIn()) {
    await Promise.race([
      runSync('auto', { noDialogs: true }).catch(() => undefined),
      new Promise<void>((resolve) => setTimeout(resolve, QUIT_TIMEOUT_MS))
    ])
  }
  repo.flush()
}

export function setPassphrase(passphrase: string, confirmation: string): boolean {
  if (!ctx || !repo) {
    return false
  }
  const checked = validateNewPassphrase(passphrase, confirmation)
  if (currentPassphrase()) {
    throw new Error(texts().errors.passphraseAlreadySet)
  }
  savePassphrase(checked)
  repo.flush()
  autoPaused = false
  errorMessage = null
  if (repo.settings().enabled) {
    status = 'idle'
  } else if (status === 'error') {
    status = 'disabled'
  }
  notify()
  if (repo.settings().enabled && isSignedIn()) {
    void runSync('auto')
  }
  return true
}

export function forgetLocalPassphrase(): boolean {
  if (!ctx || !repo) {
    return false
  }
  forgetCachedPassphrase()
  repo.updateSettings((draft) => {
    draft.passphrase = null
  })
  repo.flush()
  if (repo.settings().enabled) {
    setStatus('error', texts().errors.passphraseRequired)
  } else {
    status = 'disabled'
    errorMessage = null
    notify()
  }
  return true
}

export async function changePassphrase(passphrase: string, confirmation: string): Promise<boolean> {
  if (!ctx || !repo) {
    return false
  }
  const nextPassphrase = validateNewPassphrase(passphrase, confirmation)
  const previousPassphrase = currentPassphrase()
  if (!previousPassphrase) {
    throw new Error(texts().errors.passphraseRequired)
  }
  if (syncing) {
    throw new Error(texts().errors.syncBusy)
  }
  if (!isSignedIn()) {
    throw new Error(texts().errors.notSignedIn)
  }
  syncing = true
  setStatus('syncing', null)
  try {
    const drive = driveClient()
    const folder = await ensureFolder(drive)
    const remoteFile = await drive.findFile(DRIVE_FILE_NAME, folder.id)
    if (!remoteFile) {
      savePassphrase(nextPassphrase)
      if (repo.settings().enabled) {
        setStatus('idle', null)
      } else {
        setStatus('disabled', null)
      }
      return true
    }
    const bytes = await drive.downloadFile(remoteFile.id)
    const decoded = decodeEnvelope(bytes, ctx.store.listSlices(), { passphrase: previousPassphrase })
    if (!decoded.ok) {
      const message = decodeFailureMessage(decoded.code)
      setStatus('error', message)
      throw new Error(message)
    }
    if (decoded.legacy) {
      const proceed = await confirmDialog(texts().legacyConfirm)
      if (!proceed) {
        setStatus('idle', null)
        return false
      }
    }
    const nextBytes = encodeEnvelope(decoded.envelope, nextPassphrase)
    const uploaded = await drive.updateFile({
      fileId: remoteFile.id,
      bytes: nextBytes,
      mimeType: DRIVE_MIME
    })
    savePassphrase(nextPassphrase)
    repo.updateSettings((draft) => {
      draft.driveFolderId = folder.id
      draft.driveFileId = uploaded.id
      draft.lastKnownRemoteModifiedAt = uploaded.modifiedAt
      draft.lastKnownRemoteHash = decoded.envelope.contentHash
      draft.lastSyncAt = Date.now()
      draft.lastSyncDeviceName = draft.deviceName
    })
    legacyRemote = false
    autoPaused = false
    setStatus('success', null)
    return true
  } catch (error) {
    setStatus('error', errorToMessage(error))
    throw error
  } finally {
    syncing = false
    repo.flush()
    const next = queuedMode
    queuedMode = null
    if (next) {
      void runSync(next)
    }
  }
}

export function setSyncTransport(fetchImpl: FetchLike | null): void {
  testFetch = fetchImpl
}

export function setSyncAuthState(
  state: { signedIn: boolean; accessToken?: string; profile?: Partial<SyncAccountInfo> } | null
): void {
  if (!state || !state.signedIn) {
    testAuth = null
    notify()
    return
  }
  testAuth = {
    signedIn: true,
    accessToken: state.accessToken ?? 'test-token',
    profile: {
      name: state.profile?.name ?? 'Test User',
      email: state.profile?.email ?? 'test@example.com',
      picture: state.profile?.picture ?? ''
    }
  }
  errorMessage = null
  if (status === 'disabled' && repo?.settings().enabled) {
    status = 'idle'
  }
  notify()
}

export function clearSyncTestState(): void {
  testFetch = null
  testAuth = null
  autoPaused = false
  queuedMode = null
  syncing = false
  legacyRemote = false
  errorMessage = null
  forgetCachedPassphrase()
  status = repo?.settings().enabled ? 'idle' : 'disabled'
  notify()
}
