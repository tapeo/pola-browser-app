import type { ReactNode } from 'react'
import { invoke } from '@/shared/renderer/pola'
import { Button, FormRow } from '@/shared/renderer/ui/components'

export function WelcomeTourRow(): ReactNode {
  return (
    <FormRow label="Welcome" sub="Import your tabs, pick a theme, add extensions and set your default browser">
      <Button small onClick={() => void invoke('onboarding.open')}>
        Show welcome
      </Button>
    </FormRow>
  )
}
