import type { ReactNode } from 'react'

import { BrowserImportRows } from '@/features/onboarding/renderer'
import { t } from '@/shared/renderer/i18n'

export function ImportSection(): ReactNode {
  return (
    <div className="settings-section">
      <h2>{t('Import')}</h2>
      <p className="settings-hint">
        {t('Bring your tabs and bookmarks from another browser. Nothing in the other browser is changed, and you can keep it open.')}
      </p>
      <BrowserImportRows recheckMissing />
    </div>
  )
}
