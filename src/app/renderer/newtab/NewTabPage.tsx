import type { ViewState } from '@/shared/common/types'
import { usePolaView } from '@/shared/renderer/pola'
import { useThemeStyles } from '@/shared/renderer/useThemeStyles'
import { NewTabPanel } from '@/features/navigation/renderer'

function Page({ view }: { view: ViewState }) {
  useThemeStyles(view)
  return <NewTabPanel view={view} />
}

export function NewTabPage() {
  const view = usePolaView()
  if (!view) {
    return null
  }
  return <Page view={view} />
}
