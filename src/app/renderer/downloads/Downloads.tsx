import { usePolaView } from '@/shared/renderer/pola'
import { useThemeStyles } from '@/shared/renderer/useThemeStyles'
import { DownloadsWindow } from '@/features/downloads/renderer'

export function DownloadsPage() {
  const view = usePolaView()
  useThemeStyles(view)
  if (!view) {
    return <div className="downloads-root" />
  }
  return <DownloadsWindow view={view} />
}
