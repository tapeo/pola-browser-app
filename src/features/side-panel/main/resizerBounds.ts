import { PANEL_RESIZER_WIDTH } from '@/shared/common/constants'
import type { Rect } from '@/shared/common/types'
import type { LayoutSnapshot } from '@/shared/main/layout'

export function panelResizerBounds(layout: LayoutSnapshot): Rect | null {
  if (layout.rightAnimating || !layout.panel) {
    return null
  }
  const top = Math.max(0, Math.min(layout.chromeTop, layout.windowHeight))
  return {
    x: layout.panel.x - 1,
    y: top,
    width: PANEL_RESIZER_WIDTH,
    height: Math.max(0, layout.windowHeight - top)
  }
}

export function panelResizerShieldBounds(layout: LayoutSnapshot): Rect {
  const top = Math.max(0, Math.min(layout.chromeTop, layout.windowHeight))
  return {
    x: 0,
    y: top,
    width: layout.windowWidth,
    height: Math.max(0, layout.windowHeight - top)
  }
}
