import type { ReactNode } from 'react'
import type { ViewState } from '@/shared/common/types'
import { ThemesSection } from '@/features/themes/renderer'

export function AppearanceSection({ view }: { view: ViewState }): ReactNode {
  return <ThemesSection view={view} />
}
