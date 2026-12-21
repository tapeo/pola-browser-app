import { PANEL_RESIZER_WIDTH } from '@/shared/common/constants'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import type { ViewState } from '@/shared/common/types'
import { IconButton } from '@/shared/renderer/ui/components'

interface Props {
  view: ViewState
  mounted?: boolean
}

export function PanelHeader({ view, mounted }: Props) {
  let shown = view.panel.open
  if (mounted !== undefined) {
    shown = mounted
  }
  if (!shown || view.htmlFullScreen) {
    return null
  }
  return (
    <div className="panel-header-slot">
      <div className="panel-header" data-part="panel-header">
        <div className="panel-header-edge" style={{ width: PANEL_RESIZER_WIDTH - 1 }} />
        <IconButton small icon="home" label={t('Side panel home')} onClick={() => void invoke('sidePanel.home')} />
        <IconButton small icon="back" label={t('Go back in side panel')} onClick={() => void invoke('sidePanel.back')} />
        <IconButton small icon="reload" label={t('Reload side panel')} onClick={() => void invoke('sidePanel.reload')} />
        <div className="panel-spacer" />
        <IconButton small icon="close" label={t('Close side panel')} onClick={() => void invoke('sidePanel.close')} />
      </div>
    </div>
  )
}
