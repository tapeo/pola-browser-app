import { PANEL_RESIZER_WIDTH } from '@/shared/common/constants'
import type { Rect } from '@/shared/common/types'
import type { LayoutSnapshot } from '@/shared/main/layout'

export function panelResizerBounds(layout: LayoutSnapshot): Rect | null {
  if (layout.rightAnimating || !layout.panel) {
    return null
  }
  return {
    x: layout.panel.x - 1,
    y: 0,
    width: PANEL_RESIZER_WIDTH,
    height: layout.windowHeight
  }
}

export function panelResizerShieldBounds(layout: LayoutSnapshot): Rect {
  return {
    x: 0,
    y: 0,
    width: layout.windowWidth,
    height: layout.windowHeight
  }
}
