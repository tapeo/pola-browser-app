import type { ViewState } from '@/shared/common/types'
import { usePolaView } from '@/shared/renderer/pola'
import { useThemeStyles } from '@/shared/renderer/useThemeStyles'
import { DrmWarningPage } from '@/features/drm/renderer'

function Page({ view }: { view: ViewState }) {
  useThemeStyles(view)
  return <DrmWarningPage view={view} />
}

export function DrmWarning() {
  const view = usePolaView()
  if (!view) {
    return null
  }
  return <Page view={view} />
}
