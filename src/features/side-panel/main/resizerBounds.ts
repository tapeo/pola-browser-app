import { PANEL_RESIZER_WIDTH } from '@/shared/common/constants'
import type { Rect } from '@/shared/common/types'
import type { LayoutSnapshot } from '@/shared/main/layout'

export function panelResizerBounds(layout: LayoutSnapshot): Rect | null {
  if (layout.rightAnimating || !layout.panel) {
    return null
  }
  const top = Math.max(0, Math.min(layout.chromeTop, layout.windowHeight))
  let x = layout.panel.x - 1
  if (layout.gutter > 0) {
    const gap = Math.min(layout.gutter, layout.rightWidth)
    x = Math.round(layout.panel.x - gap / 2 - PANEL_RESIZER_WIDTH / 2)
  }
  return {
    x,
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
