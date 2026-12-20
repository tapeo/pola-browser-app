import { describe, expect, it } from 'vitest'
import { applyCheck, CLOCK_TOLERANCE_MS, OFFLINE_GRACE_MS, statusForRecord, type LicenseRecord } from './policy'

const verifiedAt = 1_000_000_000
const record: LicenseRecord = {
  key: 'KEY-1234',
  instanceId: 'lki_abc',
  email: 'buyer@example.com',
  productId: 'prod-1',
  activatedAt: verifiedAt,
  verifiedAt
}

describe('license policy', () => {
  it('treats a missing record as not activated', () => {
    expect(statusForRecord(null, verifiedAt)).toBe('not_activated')
  })

  it('stays active within the offline grace period', () => {
    expect(statusForRecord(record, verifiedAt + OFFLINE_GRACE_MS - 1)).toBe('active')
    expect(statusForRecord(record, verifiedAt + OFFLINE_GRACE_MS + 1)).toBe('needs_connection')
  })

  it('needs a connection when the clock moved back by more than a day', () => {
    expect(statusForRecord(record, verifiedAt - CLOCK_TOLERANCE_MS / 2)).toBe('active')
    expect(statusForRecord(record, verifiedAt - CLOCK_TOLERANCE_MS * 2)).toBe('needs_connection')
  })

  it('refreshes the verification date on a valid check', () => {
    const now = verifiedAt + 30 * 24 * 60 * 60 * 1000
    const next = applyCheck('valid', record, now)
    expect(next.status).toBe('active')
    expect(next.record?.verifiedAt).toBe(now)
  })

  it('revokes immediately on an invalid check', () => {
    const next = applyCheck('invalid', record, verifiedAt + 1000)
    expect(next).toEqual({ status: 'revoked', record: null })
  })

  it('keeps the record and falls back to the grace on an unreachable server', () => {
    const next = applyCheck('unreachable', record, verifiedAt + 1000)
    expect(next.status).toBe('active')
    expect(next.record).toEqual(record)
    expect(applyCheck('unreachable', record, verifiedAt + OFFLINE_GRACE_MS + 1).status).toBe('needs_connection')
  })
})
