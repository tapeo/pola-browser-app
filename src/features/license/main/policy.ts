import type { LicenseStatus } from '@/shared/common/types'
import { OFFLINE_DAYS, TRIAL_DAYS } from '../shared/constants'

export interface LicenseRecord {
  key: string
  instanceId: string
  email: string | null
  productId: string | null
  activatedAt: number
  verifiedAt: number
}

export type LicenseCheck = 'valid' | 'invalid' | 'unreachable'

export const OFFLINE_GRACE_MS = OFFLINE_DAYS * 24 * 60 * 60 * 1000
export const TRIAL_MS = TRIAL_DAYS * 24 * 60 * 60 * 1000
export const CLOCK_TOLERANCE_MS = 24 * 60 * 60 * 1000

export function statusForRecord(record: LicenseRecord | null, now: number): LicenseStatus {
  if (!record) {
    return 'not_activated'
  }
  const elapsed = now - record.verifiedAt
  if (elapsed < -CLOCK_TOLERANCE_MS || elapsed > OFFLINE_GRACE_MS) {
    return 'needs_connection'
  }
  return 'active'
}

export function applyCheck(
  check: LicenseCheck,
  record: LicenseRecord,
  now: number
): { status: LicenseStatus; record: LicenseRecord | null } {
  if (check === 'valid') {
    return { status: 'active', record: { ...record, verifiedAt: now } }
  }
  if (check === 'invalid') {
    return { status: 'revoked', record: null }
  }
  return { status: statusForRecord(record, now), record }
}

export function checkFromValidation(valid: boolean): LicenseCheck {
  return valid ? 'valid' : 'invalid'
}

export function trialEndsAt(trialStartedAt: number): number {
  return trialStartedAt + TRIAL_MS
}

export function trialStatus(trialStartedAt: number | null, now: number): LicenseStatus {
  if (trialStartedAt === null) {
    return 'not_activated'
  }
  return now < trialEndsAt(trialStartedAt) ? 'trial' : 'trial_expired'
}

export function trialDaysLeft(trialStartedAt: number, now: number): number {
  const remaining = trialEndsAt(trialStartedAt) - now
  if (remaining <= 0) {
    return 0
  }
  return Math.ceil(remaining / (24 * 60 * 60 * 1000))
}
