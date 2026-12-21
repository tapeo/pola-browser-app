import { currentPlatformCapabilities } from '@/shared/renderer/platform'
import { t } from '@/shared/renderer/i18n'
import { ArcImportGroup } from '@/features/arc-import/renderer'
import { ChromeImportGroup } from '@/features/chrome-import/renderer'
import { SafariImportGroup } from '@/features/safari-import/renderer'
import { ZenImportGroup } from '@/features/zen-import/renderer'

export function ImportSection() {
  const showSafari = currentPlatformCapabilities().supportsSafariImport
  return (
    <div className="settings-section">
      <h2>{t('Import')}</h2>
      <p className="settings-hint">
        {t('Bring your tabs and bookmarks from another browser. Nothing in the other browser is changed, and you can keep it open.')}
      </p>
      <ZenImportGroup />
      <ArcImportGroup />
      <ChromeImportGroup />
      {showSafari ? <SafariImportGroup /> : null}
    </div>
  )
}
