import type { ReactNode } from 'react'
import type { TabLayout, ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'

function currentTabLayout(view: ViewState): TabLayout {
  if (view.settings.tabLayout === 'top') {
    return 'top'
  }
  return 'sidebar'
}

export function TabLayoutStep({ view }: { view: ViewState }): ReactNode {
  const current = currentTabLayout(view)
  const choose = (next: TabLayout): void => {
    void invoke('shell.updateSettings', { patch: { tabLayout: next } })
  }
  let sidebarClass = 'welcome-theme-card'
  if (current === 'sidebar') {
    sidebarClass += ' active'
  }
  let topClass = 'welcome-theme-card'
  if (current === 'top') {
    topClass += ' active'
  }
  return (
    <div className="welcome-layout-grid" role="radiogroup" aria-label={t('Tab position')}>
      <label className={sidebarClass}>
        <input
          type="radio"
          className="welcome-theme-radio"
          name="welcome-tab-layout"
          value="sidebar"
          checked={current === 'sidebar'}
          aria-label={t('Sidebar')}
          onChange={() => choose('sidebar')}
        />
        <span className="welcome-layout-preview" aria-hidden="true">
          <span className="welcome-layout-side" />
        </span>
        <span className="welcome-theme-text">
          <span className="welcome-theme-name">{t('Sidebar')}</span>
          <span className="welcome-theme-caption">{t('Pinned tabs and folders down the side.')}</span>
        </span>
      </label>
      <label className={topClass}>
        <input
          type="radio"
          className="welcome-theme-radio"
          name="welcome-tab-layout"
          value="top"
          checked={current === 'top'}
          aria-label={t('At the top')}
          onChange={() => choose('top')}
        />
        <span className="welcome-layout-preview" aria-hidden="true">
          <span className="welcome-layout-top" />
          <span className="welcome-layout-toolbar" />
        </span>
        <span className="welcome-theme-text">
          <span className="welcome-theme-name">{t('At the top')}</span>
          <span className="welcome-theme-caption">{t('A two-row bar with the tabs above the address.')}</span>
        </span>
      </label>
    </div>
  )
}
