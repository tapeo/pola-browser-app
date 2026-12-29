import type { OnboardingView } from '@/shared/common/types'

export type { OnboardingView }

export type OnboardingStatus = 'pending' | 'completed' | 'skipped' | 'preexisting'

export type OnboardingOutcome = 'completed' | 'skipped'

export interface OnboardingState {
  status: OnboardingStatus
  updatedAt: number | null
}

export type OnboardingStepId = 'import' | 'tab-layout' | 'theme' | 'extensions' | 'default-browser'

export interface OnboardingStep {
  id: OnboardingStepId
  title: string
  body: string
  note: string | null
}
