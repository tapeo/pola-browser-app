import type { ReactNode } from 'react'
import { t } from '@/shared/renderer/i18n'
import { Button, FormGroup, FormRow } from '@/shared/renderer/ui/components'
import { subtitleFor, useDefaultBrowser } from '@/features/default-browser/renderer'
import { StatsPreview } from './StatsPreview'

export function DefaultBrowserStep(): ReactNode {
  const browser = useDefaultBrowser()
  const { status, waiting, error } = browser
  const subtitle = subtitleFor(status, waiting, error)
  const disabled = status.state !== 'other' || waiting

  let control: ReactNode = null
  if (status.state === 'default') {
    control = <span className="welcome-value">Pola</span>
  } else if (status.state !== 'checking') {
    control = (
      <Button small disabled={disabled} onClick={() => void browser.makeDefault()}>
        {t('Make default')}
      </Button>
    )
  }

  return (
    <>
      <FormGroup>
        <FormRow label={t('Default browser')} sub={subtitle}>
          {control}
        </FormRow>
      </FormGroup>
      <StatsPreview />
    </>
  )
}
