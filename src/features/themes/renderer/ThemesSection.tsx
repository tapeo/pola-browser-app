import { useState } from 'react'
import type { ReactNode } from 'react'
import type { ThemeSummary, ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { Button } from '@/shared/renderer/ui/components'

import { ThemeGuidePanel } from './ThemeGuidePanel'
import { ThemeImportPanel } from './ThemeImportPanel'
import { ThemeModeRow } from './ThemeModeRow'
import { ThemeSlotList } from './ThemeSlotList'

function issuePrefix(theme: ThemeSummary): string {
  if (theme.fileName) {
    return theme.fileName
  }
  return theme.name
}

export function ThemesSection({ view }: { view: ViewState }): ReactNode {
  const [importOpen, setImportOpen] = useState(false)
  const [guideOpen, setGuideOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const themesView = view.themes
  if (!themesView) {
    return null
  }
  const issueRows: string[] = []
  for (const theme of themesView.themes) {
    for (const issue of theme.issues) {
      issueRows.push(`${issuePrefix(theme)}: ${issue}`)
    }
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
  let noticeRow: ReactNode = null
  if (notice) {
    noticeRow = <p className="settings-hint settings-notice">{notice}</p>
  }
  let importPanel: ReactNode = null
  if (importOpen) {
    importPanel = <ThemeImportPanel customCss={themesView.customCss} onClose={closeImport} onAdded={themeAdded} />
  }
  let guidePanel: ReactNode = null
  if (guideOpen) {
    guidePanel = <ThemeGuidePanel onClose={closeGuide} />
  }
  return (
    <div className="settings-section" onClickCapture={() => setNotice('')}>
      <h2>{t('Theme')}</h2>
      <p className="settings-hint">
        {t('Themes are JSON files in {dir}. Paste one here or add it to the folder. Edits apply right away, without a restart. The folder also has design.md, a complete guide to writing themes.', { dir: themesView.dir })}
      </p>
      <div className="settings-toolbar">
        <Button
          onClick={() => {
            setNotice('')
            void invoke('themes.create')
          }}
        >
          {t('New theme')}
        </Button>
        <Button
          disabled={importOpen}
          onClick={() => {
            setNotice('')
            setGuideOpen(false)
            setImportOpen(true)
          }}
        >
          {t('Paste JSON')}
        </Button>
        <Button
          disabled={guideOpen}
          onClick={() => {
            setNotice('')
            setImportOpen(false)
            setGuideOpen(true)
          }}
        >
          {t('Theme guide')}
        </Button>
        <Button
          onClick={() => {
            setNotice('')
            void invoke('themes.openFolder')
          }}
        >
          {t('Open themes folder')}
        </Button>
      </div>
      {importPanel}
      {guidePanel}
      {issueRows.length > 0 ? (
        <div className="settings-errors">
          {issueRows.map((line, index) => (
            <div key={index} className="settings-error">
              {line}
            </div>
          ))}
        </div>
      ) : null}
      {noticeRow}
      <ThemeModeRow view={view} />
      <ThemeSlotList view={view} slot="light" />
      <ThemeSlotList view={view} slot="dark" />
    </div>
  )
}
