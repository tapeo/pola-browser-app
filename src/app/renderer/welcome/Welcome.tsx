import type { ViewState } from '@/shared/common/types'
import { usePolaView } from '@/shared/renderer/pola'
import { useThemeStyles } from '@/shared/renderer/useThemeStyles'
import { WelcomeTour } from '@/features/onboarding/renderer'

function Page({ view }: { view: ViewState }) {
  useThemeStyles(view)
  return <WelcomeTour view={view} />
}

export function Welcome() {
  const view = usePolaView()
  if (!view) {
    return null
  }
  return <Page view={view} />
}
