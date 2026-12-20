import type { OnboardingOutcome, OnboardingStatus } from '../shared/types'

export function resolveStartStatus(
  stored: OnboardingStatus,
  onboardingRestored: boolean,
  spacesRestored: boolean
): OnboardingStatus {
  if (stored === 'pending' && !onboardingRestored && spacesRestored) {
    return 'preexisting'
  }
  return stored
}

export function applyOutcomeStatus(current: OnboardingStatus, outcome: OnboardingOutcome): OnboardingStatus {
  if (current === 'completed' && outcome === 'skipped') {
    return 'completed'
  }
  return outcome
}

export function shouldAutoOpen(status: OnboardingStatus, env: Record<string, string | undefined>): boolean {
  if (status !== 'pending') {
    return false
  }
  if (env.POLA_BENCH === '1') {
    return false
  }
  if (env.POLA_E2E === '1' && env.POLA_E2E_ONBOARDING !== '1') {
    return false
  }
  return true
}
