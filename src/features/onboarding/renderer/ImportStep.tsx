import type { ReactNode } from 'react'

import { t } from '@/shared/renderer/i18n'
import { invoke } from '@/shared/renderer/pola'
import { Button } from '@/shared/renderer/ui/components'

import { BrowserImportRows } from './BrowserImportRows'

export function ImportStep(): ReactNode {
  return (
    <>
      <BrowserImportRows recheckMissing={false} />
      <div className="welcome-license-link">
        <Button variant="plain" small onClick={() => void invoke('shell.openSettings', { section: 'license' })}>
          {t('I already have a license')}
        </Button>
      </div>
    </>
  )
}
