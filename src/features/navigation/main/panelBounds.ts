import {
  MAX_NEW_TAB_PANEL_HEIGHT,
  NEW_TAB_PANEL_HEIGHT,
  NEW_TAB_PANEL_WIDTH,
  NEW_TAB_SHADOW_INSET
} from '@/shared/common/constants'
import type { Rect } from '@/shared/common/types'
import type { LayoutSnapshot, SidebarPosition } from '@/shared/main/layout'

export { MAX_NEW_TAB_PANEL_HEIGHT, NEW_TAB_PANEL_HEIGHT, NEW_TAB_PANEL_WIDTH, NEW_TAB_SHADOW_INSET }

const HORIZONTAL_PAD = NEW_TAB_SHADOW_INSET.left + NEW_TAB_SHADOW_INSET.right
const VERTICAL_PAD = NEW_TAB_SHADOW_INSET.top + NEW_TAB_SHADOW_INSET.bottom

export function newTabRegion(layout: LayoutSnapshot, sidebarPosition: SidebarPosition): { x: number; width: number } {
  let sidebarSpan = 0
  if (layout.sidebarWidth > 0) {
    sidebarSpan = layout.sidebarWidth + layout.divider
  }
  let x = sidebarSpan
  if (sidebarPosition === 'right') {
    x = 0
  }
  return {
    x,
    width: Math.max(0, layout.windowWidth - sidebarSpan)
  }
}

export function newTabPanelBounds(
  tab: Rect,
  region: { x: number; width: number },
  windowWidth: number,
  cardHeight = NEW_TAB_PANEL_HEIGHT
): Rect {
  const clampedCardHeight = Math.min(MAX_NEW_TAB_PANEL_HEIGHT, Math.max(NEW_TAB_PANEL_HEIGHT, cardHeight))
  const availableWidth = Math.max(200, region.width - HORIZONTAL_PAD - 16)
  const cardWidth = Math.min(NEW_TAB_PANEL_WIDTH, availableWidth)
  const viewWidth = Math.min(region.width, cardWidth + HORIZONTAL_PAD)
  const desiredViewHeight = clampedCardHeight + VERTICAL_PAD
  const viewHeight = Math.min(desiredViewHeight, tab.height)
  const centeredX = Math.round((windowWidth - viewWidth) / 2)
  const minX = region.x
  const maxX = region.x + region.width - viewWidth
  const x = Math.max(minX, Math.min(centeredX, maxX))
  const cardTop = Math.min(96, Math.max(48, Math.round(tab.height * 0.12)))
  const preferredY = tab.y + cardTop - NEW_TAB_SHADOW_INSET.top
  const y = Math.max(tab.y, Math.min(preferredY, tab.y + tab.height - viewHeight))
  return {
    x,
    y,
    width: viewWidth,
    height: viewHeight
  }
}
