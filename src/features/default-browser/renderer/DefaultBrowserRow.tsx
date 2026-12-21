import type { ReactNode } from 'react'
import { t } from '@/shared/renderer/i18n'
import { Button, FormRow } from '@/shared/renderer/ui/components'
import { subtitleFor, useDefaultBrowser } from './useDefaultBrowser'

export function DefaultBrowserRow(): ReactNode {
  const browser = useDefaultBrowser()
  const { status, waiting, error } = browser
  const disabled = status.state !== 'other' || waiting
  const subtitle = subtitleFor(status, waiting, error)
  let control: ReactNode = (
    <Button small disabled={disabled} onClick={() => void browser.makeDefault()}>
      {t('Make default')}
    </Button>
  )
  if (status.state === 'checking') {
    control = null
  } else if (status.state === 'default') {
    control = <span className="settings-row-value">Pola</span>
  }
  return (
    <FormRow label={t('Default browser')} sub={subtitle}>
      {control}
    </FormRow>
  )
}
