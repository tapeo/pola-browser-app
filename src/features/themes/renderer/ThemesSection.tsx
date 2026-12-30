import { useState } from 'react'
import type { ReactNode } from 'react'
import type { ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { Icon } from '@/shared/renderer/ui/Icon'
import { Button } from '@/shared/renderer/ui/components'

import { AppearanceCards } from './AppearanceCards'
import { ThemeGuidePanel } from './ThemeGuidePanel'
import { ThemeImportPanel } from './ThemeImportPanel'
import { ThemeLinkPanel } from './ThemeLinkPanel'
import { ThemeModeRow } from './ThemeModeRow'
import { ThemePicker } from './ThemePicker'

export function ThemesSection({ view }: { view: ViewState }): ReactNode {
  const [importOpen, setImportOpen] = useState(false)
  const [guideOpen, setGuideOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [linkNotice, setLinkNotice] = useState('')
  const themesView = view.themes
  if (!themesView) {
    return null
  }
  const closeImport = (): void => {
    setImportOpen(false)
  }
  const closeGuide = (): void => {
    setGuideOpen(false)
  }
  const themeAdded = (message: string): void => {
    setNotice(message)
    setImportOpen(false)
  }
  const openImport = (): void => {
    setNotice('')
    setGuideOpen(false)
    setImportOpen(true)
  }
  const openGuide = (): void => {
    setNotice('')
    setImportOpen(false)
    setGuideOpen(true)
  }
  let noticeRow: ReactNode = null
  if (notice) {
    noticeRow = <p className="settings-hint settings-notice">{notice}</p>
  }
  let linkPanel: ReactNode = null
  if (themesView.link) {
    linkPanel = <ThemeLinkPanel themesView={themesView} link={themesView.link} onApplied={setLinkNotice} />
  } else if (linkNotice) {
    linkPanel = (
      <p className="settings-hint settings-notice" role="status">
        {linkNotice}
      </p>
    )
  }
  let importPanel: ReactNode = null
  if (importOpen) {
    importPanel = (
      <ThemeImportPanel customCss={themesView.customCss} slot={themesView.slot} onClose={closeImport} onAdded={themeAdded} />
    )
  }
  let guidePanel: ReactNode = null
  if (guideOpen) {
    guidePanel = <ThemeGuidePanel onClose={closeGuide} />
  }
  return (
    <div
      className="settings-section"
      onClickCapture={() => {
        setNotice('')
        setLinkNotice('')
      }}
    >
      <h2>{t('Appearance')}</h2>
      <AppearanceCards themesView={themesView} />
      <div className="themes-header">
        <h3 className="themes-title">{t('Themes')}</h3>
        <div className="themes-actions">
          <Button
            small
            onClick={() => {
              setNotice('')
              void invoke('themes.create')
            }}
          >
            <Icon name="edit" size={12} />
            {t('New theme')}
          </Button>
          <Button small disabled={importOpen} onClick={openImport}>
            <Icon name="plus" size={12} />
            {t('Paste JSON')}
          </Button>
        </div>
      </div>
      {linkPanel}
      {noticeRow}
      {importPanel}
      {guidePanel}
      <ThemePicker themesView={themesView} />
      <div className="themes-links">
        <Button variant="plain" small onClick={() => void invoke('themes.openGallery')}>
          {t('More themes')}
        </Button>
        <Button variant="plain" small disabled={guideOpen} onClick={openGuide}>
          {t('Theme guide')}
        </Button>
        <Button variant="plain" small onClick={() => void invoke('themes.openFolder')}>
          {t('Open themes folder')}
        </Button>
      </div>
      <ThemeModeRow view={view} />
    </div>
  )
}
