import type { ReactNode } from 'react'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { Button, FormRow } from '@/shared/renderer/ui/components'

export function WelcomeTourRow(): ReactNode {
  return (
    <FormRow label={t('Welcome')} sub={t('Import your tabs, choose the tab style, pick a theme, add extensions and set your default browser')}>
      <Button small onClick={() => void invoke('onboarding.open')}>
        {t('Show welcome')}
      </Button>
    </FormRow>
  )
}
