import type { ViewState } from '@/shared/common/types'
import { siteLabel } from '@/shared/common/url'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { Button } from '@/shared/renderer/ui/components'
import { pageCoverFor } from '@/features/tabs/shared/pageCover'

export function PageCover({ view }: { view: ViewState }) {
  const activeId = view.activeTabId
  if (!activeId) {
    return null
  }
  const tab = view.tabs[activeId]
  if (!tab) {
    return null
  }
  const runtime = tab.runtime
  const cover = pageCoverFor({
    crashed: runtime.crashed,
    interrupted: runtime.interrupted,
    error: runtime.error,
    site: siteLabel(runtime.error?.url || tab.record.url)
  })
  if (!cover) {
    return null
  }
  const title = t(cover.titleKey, cover.titleParams)
  return (
    <div className="page-cover" data-testid="page-cover" data-kind={cover.kind} role="alert">
      <div className="page-cover-title">{title}</div>
      {cover.detail ? <div className="page-cover-detail">{cover.detail}</div> : null}
      <Button onClick={() => void invoke('tabs.reload', { tabId: tab.record.id })}>{t(cover.actionKey)}</Button>
    </div>
  )
}
