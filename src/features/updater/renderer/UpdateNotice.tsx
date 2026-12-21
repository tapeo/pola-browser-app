import type { ReactNode } from 'react'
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
      <div className="update-notice-title">Pola {version} is available</div>
      <div className="update-notice-actions">
        <Button
          variant="primary"
          small
          data-testid="update-notice-download"
          onClick={() => void invoke('updater.openDownloadPage')}
        >
          Download
        </Button>
        <Button variant="plain" small onClick={() => void invoke('updater.dismiss')}>
          Later
        </Button>
      </div>
    </div>
  )
}
