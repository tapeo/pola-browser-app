import type { ReactNode } from 'react'
import { t } from '@/shared/renderer/i18n'
import { invoke } from '@/shared/renderer/pola'
import { Button } from '@/shared/renderer/ui/components'
import { useUpdater } from './useUpdater'

export function UpdateNotice({ suppressed = false }: { suppressed?: boolean }): ReactNode {
  const updater = useUpdater()
  if (!updater || suppressed || updater.status !== 'available' || !updater.release) {
    return null
  }
  const { version } = updater.release
  if (updater.dismissedVersion === version) {
    return null
  }
  return (
    <div className="update-notice" role="status" data-part="update-notice" data-testid="update-notice">
      <div className="update-notice-title">{t('Pola {version} is available', { version })}</div>
      <div className="update-notice-actions">
        <Button
          variant="primary"
          small
          data-testid="update-notice-download"
          onClick={() => void invoke('updater.openDownloadPage')}
        >
          {t('Download')}
        </Button>
        <Button variant="plain" small onClick={() => void invoke('updater.dismiss')}>
          {t('Later')}
        </Button>
      </div>
    </div>
  )
}
