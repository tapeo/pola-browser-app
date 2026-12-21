import type { ReactNode } from 'react'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { Button } from '@/shared/renderer/ui/components'
import { useUpdater } from './useUpdater'

function openAbout(): void {
  void invoke('shell.openSettings', { section: 'about' })
}

export function UpdateNotice({ suppressed = false }: { suppressed?: boolean }): ReactNode {
  const updater = useUpdater()
  if (!updater || suppressed || !updater.release) {
    return null
  }
  const { release, status } = updater
  if (updater.dismissedVersion === release.version) {
    return null
  }
  if (status === 'ready') {
    return (
      <div className="update-notice" role="status" data-part="update-notice" data-variant="ready" data-testid="update-notice">
        <div className="update-notice-title">{t('Pola {version} is ready', { version: release.version })}</div>
        <div className="update-notice-actions">
          <Button variant="primary" small onClick={() => void invoke('updater.installAndRestart')}>
            {t('Restart to Update')}
          </Button>
          <Button variant="plain" small onClick={() => void invoke('updater.dismiss')}>
            {t('Later')}
          </Button>
        </div>
      </div>
    )
  }
  if (status === 'available' && !updater.autoDownload) {
    return (
      <button
        type="button"
        className="update-banner"
        data-part="update-notice"
        data-variant="banner"
        data-testid="update-notice"
        title={t('Open Updates in Settings')}
        onClick={openAbout}
      >
        {t('Pola {version} available', { version: release.version })}
      </button>
    )
  }
  return null
}
