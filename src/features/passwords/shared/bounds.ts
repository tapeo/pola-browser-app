import type { Rect } from '@/shared/common/types'

export const MENU_WIDTH = 320
export const MENU_ROW_HEIGHT = 34
export const MENU_PADDING = 4
export const MENU_GAP = 4
export const PROMPT_WIDTH = 340
export const PROMPT_HEIGHT = 132
export const PROMPT_MARGIN = 16
export const PANEL_WIDTH = 360
export const PANEL_ROW_HEIGHT = 46
export const PANEL_CHROME_HEIGHT = 124
export const PANEL_MAX_HEIGHT = 460
export const PANEL_MARGIN = 16
export const EDGE_MARGIN = 4
export const OVERLAY_SHADOW_INSET = {
  top: 16,
  right: 40,
  bottom: 56,
  left: 40
} as const

function clamp(value: number, minimum: number, maximum: number): number {
  if (value < minimum) {
    return minimum
  }
  if (value > maximum) {
    return maximum
  }
  return value
}

export function overlayFramePadding(): string {
  const inset = OVERLAY_SHADOW_INSET
  return `${inset.top}px ${inset.right}px ${inset.bottom}px ${inset.left}px`
}

export function menuBounds(anchor: Rect, viewport: Rect, itemCount: number): Rect {
  const inset = OVERLAY_SHADOW_INSET
  const maxPanelWidth = Math.max(0, viewport.width - inset.left - inset.right - EDGE_MARGIN * 2)
  const panelWidth = Math.min(MENU_WIDTH, maxPanelWidth)
  const wantedHeight = itemCount * MENU_ROW_HEIGHT + MENU_PADDING * 2
  const maxPanelHeight = Math.max(0, viewport.height - inset.top - inset.bottom - EDGE_MARGIN * 2)
  const panelHeight = Math.min(wantedHeight, maxPanelHeight)
  const minPanelX = viewport.x + inset.left + EDGE_MARGIN
  const maxPanelX = Math.max(minPanelX, viewport.x + viewport.width - inset.right - panelWidth - EDGE_MARGIN)
  const panelX = clamp(anchor.x, minPanelX, maxPanelX)
  const minPanelY = viewport.y + inset.top + EDGE_MARGIN
  const maxPanelY = Math.max(minPanelY, viewport.y + viewport.height - inset.bottom - panelHeight - EDGE_MARGIN)
  const below = anchor.y + anchor.height + MENU_GAP
  let panelY = below
  if (below > maxPanelY) {
    panelY = anchor.y - MENU_GAP - panelHeight
  }
  panelY = clamp(panelY, minPanelY, maxPanelY)
  return {
    x: panelX - inset.left,
    y: panelY - inset.top,
    width: panelWidth + inset.left + inset.right,
    height: panelHeight + inset.top + inset.bottom
  }
}

export function panelBounds(viewport: Rect, anchor: Rect | null, rowCount: number): Rect {
  const inset = OVERLAY_SHADOW_INSET
  const wantedHeight = Math.min(
    PANEL_CHROME_HEIGHT + Math.max(1, rowCount) * PANEL_ROW_HEIGHT,
    PANEL_MAX_HEIGHT
  )
  const maxPanelWidth = Math.max(0, viewport.width - inset.left - inset.right - EDGE_MARGIN * 2)
  const panelWidth = Math.min(PANEL_WIDTH, maxPanelWidth)
  const maxPanelHeight = Math.max(0, viewport.height - inset.top - inset.bottom - EDGE_MARGIN * 2)
  const panelHeight = Math.min(wantedHeight, maxPanelHeight)
  if (!anchor) {
    const fullWidth = panelWidth + inset.left + inset.right
    const width = Math.min(fullWidth, viewport.width)
    const height = Math.min(
      panelHeight + inset.top + inset.bottom,
      Math.max(0, viewport.height - PANEL_MARGIN * 2)
    )
    return {
      x: viewport.x + Math.round((viewport.width - width) / 2),
      y: viewport.y + PANEL_MARGIN,
      width,
      height
    }
  }
  const minPanelX = viewport.x + inset.left + EDGE_MARGIN
  const maxPanelX = Math.max(minPanelX, viewport.x + viewport.width - inset.right - panelWidth - EDGE_MARGIN)
  const panelX = clamp(anchor.x, minPanelX, maxPanelX)
  const minPanelY = viewport.y + inset.top + EDGE_MARGIN
  const maxPanelY = Math.max(minPanelY, viewport.y + viewport.height - inset.bottom - panelHeight - EDGE_MARGIN)
  const below = anchor.y + anchor.height + MENU_GAP
  let panelY = below
  if (below > maxPanelY) {
    panelY = anchor.y - MENU_GAP - panelHeight
  }
  panelY = clamp(panelY, minPanelY, maxPanelY)
  return {
    x: panelX - inset.left,
    y: panelY - inset.top,
    width: panelWidth + inset.left + inset.right,
    height: panelHeight + inset.top + inset.bottom
  }
}

export function promptBounds(viewport: Rect): Rect {
  const inset = OVERLAY_SHADOW_INSET
  const fullWidth = PROMPT_WIDTH + inset.left + inset.right
  const fullHeight = PROMPT_HEIGHT + inset.top + inset.bottom
  const width = Math.min(fullWidth, viewport.width)
  const height = Math.min(fullHeight, Math.max(0, viewport.height - PROMPT_MARGIN * 2))
  const x = viewport.x + Math.round((viewport.width - width) / 2)
  const y = viewport.y + PROMPT_MARGIN
  return { x, y, width, height }
}
