import type { ViewState } from '@/shared/common/types'
import { usePolaView } from '@/shared/renderer/pola'
import { useThemeStyles } from '@/shared/renderer/useThemeStyles'
import { ScreenSharePicker, SiteSettingsModal } from '@/features/site-settings/renderer'

function Page({ view }: { view: ViewState }) {
  useThemeStyles(view)
  if (view.screenSharePicker) {
    return <ScreenSharePicker view={view} />
  }
  return <SiteSettingsModal view={view} />
}

export function SiteSettingsPage() {
  const view = usePolaView()
  if (!view) {
    return null
  }
  return <Page view={view} />
}
