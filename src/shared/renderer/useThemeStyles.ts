import { useEffect, useRef } from 'react'
import type { ViewState } from '@/shared/common/types'
import { applyThemeView, createThemeApplyState } from '@/shared/renderer/theme'

export function useThemeStyles(view: ViewState | null): void {
  const applied = useRef(createThemeApplyState())
  useEffect(() => {
    if (!view) {
      return
    }
    applyThemeView(view, applied.current)
  }, [view])
}
