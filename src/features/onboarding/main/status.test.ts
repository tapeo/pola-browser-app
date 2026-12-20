import { describe, expect, it } from 'vitest'
import { applyOutcomeStatus, resolveStartStatus, shouldAutoOpen } from './status'

describe('onboarding status', () => {
  it('marks an existing user as preexisting', () => {
    expect(resolveStartStatus('pending', false, true)).toBe('preexisting')
  })

  it('keeps pending for a fresh install', () => {
    expect(resolveStartStatus('pending', false, false)).toBe('pending')
    expect(resolveStartStatus('pending', true, true)).toBe('pending')
  })

  it('keeps stored statuses other than pending', () => {
    expect(resolveStartStatus('completed', false, true)).toBe('completed')
    expect(resolveStartStatus('skipped', false, true)).toBe('skipped')
  })

  it('never downgrades completed with a skip', () => {
    expect(applyOutcomeStatus('completed', 'skipped')).toBe('completed')
    expect(applyOutcomeStatus('pending', 'skipped')).toBe('skipped')
    expect(applyOutcomeStatus('skipped', 'completed')).toBe('completed')
  })

  it('auto opens only when pending', () => {
    expect(shouldAutoOpen('pending', {})).toBe(true)
    expect(shouldAutoOpen('completed', {})).toBe(false)
    expect(shouldAutoOpen('preexisting', {})).toBe(false)
    expect(shouldAutoOpen('pending', { POLA_E2E: '1' })).toBe(false)
    expect(shouldAutoOpen('pending', { POLA_E2E: '1', POLA_E2E_ONBOARDING: '1' })).toBe(true)
    expect(shouldAutoOpen('pending', { POLA_BENCH: '1' })).toBe(false)
  })
})
