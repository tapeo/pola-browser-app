import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import type { ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { currentLocale, t } from '@/shared/renderer/i18n'
import { currentRendererPlatform } from '@/shared/renderer/platform'
import { Button } from '@/shared/renderer/ui/components'
import { onboardingStepsFor, WELCOME_STEP_COUNT } from '../shared/steps'
import type { OnboardingOutcome, OnboardingStepId } from '../shared/types'
import { DefaultBrowserStep } from './DefaultBrowserStep'
import { ExtensionsStep } from './ExtensionsStep'
import { ImportStep } from './ImportStep'
import { TabLayoutStep } from './TabLayoutStep'
import { ThemeStep } from './ThemeStep'
import './onboarding.css'

function StepContent({ id, view }: { id: OnboardingStepId; view: ViewState }): ReactNode {
  if (id === 'import') {
    return <ImportStep />
  }
  if (id === 'tab-layout') {
    return <TabLayoutStep view={view} />
  }
  if (id === 'theme') {
    return <ThemeStep view={view} />
  }
  if (id === 'extensions') {
    return <ExtensionsStep view={view} />
  }
  return <DefaultBrowserStep />
}

export function WelcomeTour({ view }: { view: ViewState }) {
  const [index, setIndex] = useState(0)
  const primaryRef = useRef<HTMLButtonElement | null>(null)
  const titleId = useId()
  const steps = onboardingStepsFor(currentRendererPlatform(), currentLocale())
  const step = steps[index]
  const lastStep = index === steps.length - 1

  useEffect(() => {
    const button = primaryRef.current
    if (button) {
      button.focus()
    }
  }, [index])

  const close = (outcome: OnboardingOutcome): void => {
    void invoke('onboarding.close', { outcome })
  }

  const advance = (): void => {
    if (lastStep) {
      close('completed')
      return
    }
    setIndex(index + 1)
  }

  const goBack = (): void => {
    if (index === 0) {
      return
    }
    setIndex(index - 1)
  }

  const skip = (): void => {
    close('skipped')
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'Escape') {
      return
    }
    event.preventDefault()
    if (lastStep) {
      close('completed')
      return
    }
    close('skipped')
  }

  let primaryLabel = t('Continue')
  if (lastStep) {
    primaryLabel = t('Start browsing')
  }
  let skipButton: ReactNode = null
  if (!lastStep) {
    skipButton = (
      <Button variant="plain" onClick={skip}>
        {t('Skip setup')}
      </Button>
    )
  }
  let backButton: ReactNode = null
  if (index > 0) {
    backButton = <Button onClick={goBack}>{t('Back')}</Button>
  }
  let noteNode: ReactNode = null
  if (step.note) {
    noteNode = <p className="welcome-note">{step.note}</p>
  }

  return (
    <div className="welcome-root" onKeyDown={onKeyDown}>
      <div className="welcome-band">
        <div className="welcome-drag" />
        <div key={step.id} className="welcome-step">
          <div className="welcome-live" aria-live="polite">
            <div className="welcome-counter">
              {t('Step {current} of {total}', { current: index + 1, total: WELCOME_STEP_COUNT })}
            </div>
            <h1 className="welcome-title" id={titleId}>
              {step.title}
            </h1>
            <p className="welcome-body">{step.body}</p>
          </div>
        </div>
      </div>
      <main className="welcome-panel" aria-labelledby={titleId}>
        <div className="welcome-content">
          <div key={step.id} className="welcome-step-content">
            <StepContent id={step.id} view={view} />
          </div>
        </div>
        {noteNode}
        <div className="welcome-footer">
          {skipButton}
          <div className="welcome-footer-spacer" />
          {backButton}
          <button ref={primaryRef} type="button" className="ui-button ui-button-primary" onClick={advance}>
            {primaryLabel}
          </button>
        </div>
      </main>
    </div>
  )
}
