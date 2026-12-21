import type { ViewState } from '@/shared/common/types'
import { usePolaView } from '@/shared/renderer/pola'
import { useThemeStyles } from '@/shared/renderer/useThemeStyles'
import { SiteSettingsModal } from '@/features/drm/renderer'

function Page({ view }: { view: ViewState }) {
  useThemeStyles(view)
  return <SiteSettingsModal view={view} />
}

export function SiteSettingsPage() {
  const view = usePolaView()
  if (!view) {
    return null
  }
  return <Page view={view} />
}
