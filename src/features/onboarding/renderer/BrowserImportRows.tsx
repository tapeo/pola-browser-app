import type { ReactNode } from 'react'

import { ArcImportRow } from '@/features/arc-import/renderer'
import { ChromeImportRow } from '@/features/chrome-import/renderer'
import { SafariImportRow } from '@/features/safari-import/renderer'
import { ZenImportRow } from '@/features/zen-import/renderer'
import type { BrowserImportRowProps } from '@/shared/renderer/import/ImportRow'
import { currentPlatformCapabilities } from '@/shared/renderer/platform'

export function BrowserImportRows({ recheckMissing }: BrowserImportRowProps): ReactNode {
  const { supportsArcImport, supportsSafariImport } = currentPlatformCapabilities()

  return (
    <>
      <ZenImportRow recheckMissing={recheckMissing} />
      {supportsArcImport && <ArcImportRow recheckMissing={recheckMissing} />}
      <ChromeImportRow recheckMissing={recheckMissing} />
      {supportsSafariImport && <SafariImportRow recheckMissing={recheckMissing} />}
    </>
  )
}
