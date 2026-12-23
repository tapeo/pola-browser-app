import { hostname } from 'node:os'
import { app, shell } from 'electron'
import { platformCopy } from '@/shared/common/platform'
import type { FeatureContext } from '@/shared/main/feature'
import type { LicenseStatus, LicenseView } from '@/shared/common/types'
import {
  INITIAL_CHECK_DELAY_MS,
  LIVE_BUSINESS_ID,
  LIVE_PRODUCT_IDS,
  OFFLINE_DAYS,
  PURCHASE_URL,
  RECHECK_INTERVAL_MS
} from '../shared/constants'
import {
  activateLicense,
  deactivateLicense,
  LicenseError,
  validateLicense,
  type LicenseActivation,
  type FetchLike,
  type LicenseServer
} from './dodo'
import { applyCheck, statusForRecord, trialDaysLeft, trialEndsAt, trialStatus, type LicenseCheck, type LicenseRecord } from './policy'
import { LicenseRepo } from './store'
import { licensePlatform } from './platform'
import { forgetKey, readKey, storeKey } from './vault'

let ctx: FeatureContext | null = null
let repo: LicenseRepo | null = null
let status: LicenseStatus = 'not_activated'
let revoked = false
let testFetch: FetchLike | null = null
let initialTimer: ReturnType<typeof setTimeout> | null = null
let recheckTimer: ReturnType<typeof setTimeout> | null = null

function notify(): void {
  ctx?.ui.notify()
}

function currentFetch(): FetchLike {
  return testFetch ?? globalThis.fetch
}

function serverForBuild(): LicenseServer {
  if (app.isPackaged) {
    return 'live'
  }
  const override = (process.env.POLA_LICENSE_SERVER ?? '').trim().toLowerCase()
  if (override === 'live' || override === 'test') {
    return override
  }
  if (process.env.POLA_E2E === '1') {
    return 'test'
  }
  return 'test'
}

function isPolaActivation(activation: LicenseActivation): boolean {
  return (
    activation.businessId === LIVE_BUSINESS_ID &&
    activation.productId !== null &&
    LIVE_PRODUCT_IDS.includes(activation.productId)
  )
}

function deviceLabel(version: string): string {
  const name = hostname().replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
  const fallback = licensePlatform === 'darwin' ? 'Mac' : licensePlatform === 'win32' ? 'PC' : platformCopy(licensePlatform).osName
  const label = name ? `${name} · Pola ${version}` : `${fallback} · Pola ${version}`
  return label.slice(0, 100)
}

function storedRecord(): LicenseRecord | null {
  if (!repo) {
    return null
  }
  const stored = repo.stored()
  if (!stored.keyBlob || !stored.instanceId || stored.activatedAt === null || stored.verifiedAt === null) {
    return null
  }
  const key = readKey(stored.keyBlob)
  if (!key) {
    return null
  }
  return {
    key,
    instanceId: stored.instanceId,
    email: stored.email || null,
    productId: stored.productId || null,
    activatedAt: stored.activatedAt,
    verifiedAt: stored.verifiedAt
  }
}

function saveRecord(record: LicenseRecord): void {
  if (!repo) {
    return
  }
  const keyBlob = storeKey(record.key)
  repo.update((draft) => {
    draft.keyBlob = keyBlob
    draft.keyTail = record.key.slice(-4)
    draft.instanceId = record.instanceId
    draft.email = record.email ?? ''
    draft.productId = record.productId ?? ''
    draft.activatedAt = record.activatedAt
    draft.verifiedAt = record.verifiedAt
    draft.revoked = false
  })
  repo.flush()
}

function clearRecord(nextRevoked: boolean): void {
  forgetKey()
  repo?.clearActivation(nextRevoked)
  repo?.flush()
}

export function buildLicenseView(): LicenseView {
  const stored = repo?.stored()
  const record = storedRecord()
  const now = Date.now()
  let current: LicenseStatus
  if (revoked) {
    current = 'revoked'
  } else if (record) {
    current = status === 'needs_connection' ? 'needs_connection' : 'active'
  } else {
    current = trialStatus(stored?.trialStartedAt ?? null, now)
  }
  const trialStartedAt = stored?.trialStartedAt ?? null
  return {
    status: current,
    unlocked: current === 'active',
    keyTail: record ? stored?.keyTail || null : null,
    email: record?.email ?? null,
    productId: record?.productId ?? null,
    deviceName: deviceLabel(ctx?.version ?? ''),
    activatedAt: record?.activatedAt ?? null,
    verifiedAt: record?.verifiedAt ?? null,
    offlineDays: OFFLINE_DAYS,
    trialStartedAt,
    trialEndsAt: trialStartedAt === null ? null : trialEndsAt(trialStartedAt),
    trialDaysLeft: trialStartedAt !== null && !record ? trialDaysLeft(trialStartedAt, now) : null,
    purchaseUrl: PURCHASE_URL,
    errorMessage: null
  }
}

export function setupEngine(featureCtx: FeatureContext): void {
  ctx = featureCtx
  repo = new LicenseRepo(app.getPath('userData'))
  repo.load()
  if (repo.stored().trialStartedAt === null) {
    repo.update((draft) => {
      draft.trialStartedAt = Date.now()
    })
    repo.flush()
  }
  revoked = repo.stored().revoked
  const record = storedRecord()
  status = record ? statusForRecord(record, Date.now()) : 'not_activated'
}

export async function verifyLicense(options?: { background?: boolean }): Promise<LicenseView> {
  const record = storedRecord()
  if (!record) {
    status = revoked ? 'revoked' : 'not_activated'
    notify()
    return buildLicenseView()
  }
  try {
    const valid = await validateLicense({
      server: serverForBuild(),
      key: record.key,
      instanceId: record.instanceId,
      fetchImpl: currentFetch()
    })
    const check: LicenseCheck = valid ? 'valid' : 'invalid'
    const next = applyCheck(check, record, Date.now())
    if (next.record) {
      revoked = false
      saveRecord(next.record)
    } else {
      revoked = true
      clearRecord(true)
    }
    status = next.status
    notify()
    return buildLicenseView()
  } catch (error) {
    const next = applyCheck('unreachable', record, Date.now())
    status = next.status
    notify()
    if (options?.background) {
      const message = error instanceof Error ? error.message : String(error)
      ctx?.log(`license: check failed: ${message}`)
      return buildLicenseView()
    }
    throw error
  }
}

async function resumeActivation(key: string): Promise<LicenseRecord | null> {
  const stored = repo?.stored()
  if (!stored?.instanceId || !key) {
    return null
  }
  try {
    const valid = await validateLicense({
      server: serverForBuild(),
      key,
      instanceId: stored.instanceId,
      fetchImpl: currentFetch()
    })
    if (!valid) {
      return null
    }
  } catch {
    return null
  }
  const now = Date.now()
  return {
    key,
    instanceId: stored.instanceId,
    email: stored.email || null,
    productId: stored.productId || null,
    activatedAt: now,
    verifiedAt: now
  }
}

export async function activate(key: string): Promise<LicenseView> {
  const trimmed = key.trim()
  try {
    const resumed = await resumeActivation(trimmed)
    if (resumed) {
      revoked = false
      saveRecord(resumed)
      status = 'active'
      notify()
      return buildLicenseView()
    }
    const server = serverForBuild()
    const activation = await activateLicense({
      server,
      key: trimmed,
      deviceName: deviceLabel(ctx?.version ?? ''),
      fetchImpl: currentFetch()
    })
    if (server === 'live' && !isPolaActivation(activation)) {
      await deactivateLicense({
        server,
        key: trimmed,
        instanceId: activation.instanceId,
        fetchImpl: currentFetch()
      }).catch(() => undefined)
      throw new LicenseError('wrong_product')
    }
    const now = Date.now()
    const record: LicenseRecord = {
      key: trimmed,
      instanceId: activation.instanceId,
      email: activation.email,
      productId: activation.productId,
      activatedAt: now,
      verifiedAt: now
    }
    revoked = false
    saveRecord(record)
    status = 'active'
    notify()
    return buildLicenseView()
  } catch (error) {
    if (error instanceof LicenseError) {
      throw error
    }
    throw new LicenseError('network')
  }
}

export async function deactivate(): Promise<LicenseView> {
  const record = storedRecord()
  if (!record) {
    clearRecord(false)
    revoked = false
    status = 'not_activated'
    notify()
    return buildLicenseView()
  }
  try {
    await deactivateLicense({
      server: serverForBuild(),
      key: record.key,
      instanceId: record.instanceId,
      fetchImpl: currentFetch()
    })
    clearRecord(false)
    revoked = false
    status = 'not_activated'
    notify()
    return buildLicenseView()
  } catch (error) {
    if (error instanceof LicenseError) {
      throw error
    }
    throw new LicenseError('network')
  }
}

export async function openPurchase(): Promise<boolean> {
  await shell.openExternal(PURCHASE_URL)
  return true
}

function scheduleRecheck(): void {
  if (recheckTimer) {
    clearTimeout(recheckTimer)
  }
  recheckTimer = setTimeout(() => {
    recheckTimer = null
    void verifyLicense({ background: true })
      .catch(() => undefined)
      .finally(() => {
        scheduleRecheck()
      })
  }, RECHECK_INTERVAL_MS)
}

export function startEngine(featureCtx: FeatureContext): void {
  ctx = featureCtx
  if (!repo) {
    return
  }
  if (initialTimer) {
    clearTimeout(initialTimer)
  }
  initialTimer = setTimeout(() => {
    initialTimer = null
    void verifyLicense({ background: true }).catch(() => undefined)
  }, INITIAL_CHECK_DELAY_MS)
  scheduleRecheck()
}

export function stopEngine(): void {
  if (initialTimer) {
    clearTimeout(initialTimer)
    initialTimer = null
  }
  if (recheckTimer) {
    clearTimeout(recheckTimer)
    recheckTimer = null
  }
  repo?.flush()
}

export function debugSetTrialDaysAgo(daysAgo: number): LicenseView {
  if (!repo) {
    return buildLicenseView()
  }
  const now = Date.now()
  clearRecord(false)
  revoked = false
  status = 'not_activated'
  repo.update((draft) => {
    draft.trialStartedAt = now - Math.max(0, daysAgo) * 24 * 60 * 60 * 1000
    draft.revoked = false
  })
  repo.flush()
  notify()
  return buildLicenseView()
}

export function setLicenseTransport(fetchImpl: FetchLike | null): void {
  testFetch = fetchImpl
}

export function clearLicenseTestState(): void {
  testFetch = null
}
