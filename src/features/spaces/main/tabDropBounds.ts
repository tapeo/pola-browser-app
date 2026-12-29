import { PANEL_MIN_WIDTH } from '@/shared/common/constants'
import type { Rect } from '@/shared/common/types'
import type { LayoutSnapshot, SidebarPosition } from '@/shared/main/layout'

export type TabDropPanelMode = 'open' | 'closed'

export interface TabDropZones {
  overlay: Rect
  main: Rect
  panel: Rect
  panelMode: TabDropPanelMode
}

const CLOSED_EDGE_MIN_WIDTH = 120
const CLOSED_EDGE_RATIO = 0.25
const CLOSED_EDGE_MAX_RATIO = 0.4

function roundNonNegative(value: number): number {
  if (!Number.isFinite(value) || value < 0) {
    return 0
  }
  return Math.round(value)
}

function closedEdgeWidth(overlayWidth: number): number {
  const desired = Math.min(
    PANEL_MIN_WIDTH,
    Math.max(CLOSED_EDGE_MIN_WIDTH, Math.round(overlayWidth * CLOSED_EDGE_RATIO))
  )
  return Math.min(desired, Math.floor(overlayWidth * CLOSED_EDGE_MAX_RATIO))
}

export function tabDropBounds(layout: LayoutSnapshot, sidebarPosition: SidebarPosition): TabDropZones | null {
  if (layout.htmlFullScreen) {
    return null
  }
  const windowWidth = layout.windowWidth
  const windowHeight = layout.windowHeight
  if (windowWidth <= 0 || windowHeight <= 0) {
    return null
  }
  const sidebarSpan = layout.sidebarInset
  let overlayX = 0
  let overlayWidth = windowWidth - sidebarSpan
  if (sidebarPosition !== 'right') {
    overlayX = sidebarSpan
  }
  if (overlayWidth <= 0) {
    return null
  }
  const chromeTop = Math.min(roundNonNegative(layout.chromeTop), windowHeight)
  const contentHeight = roundNonNegative(windowHeight - chromeTop)
  if (contentHeight <= 0) {
    return null
  }
  const overlay: Rect = { x: overlayX, y: chromeTop, width: overlayWidth, height: contentHeight }
  if (layout.gutter > 0) {
    return roundedZones(layout, overlay, sidebarPosition)
  }
  const topInset = Math.min(roundNonNegative(layout.topInset), windowHeight)
  const findOffset = roundNonNegative(topInset - chromeTop)
  const openPanel = layout.targetRightWidth > 0 && !layout.rightClosing
  if (openPanel) {
    let panelLocalX = overlayWidth
    if (layout.panel) {
      panelLocalX = Math.min(Math.max(layout.panel.x - overlayX, 0), overlayWidth)
    } else {
      const width = Math.min(Math.round(layout.targetRightWidth), Math.floor(overlayWidth * 0.5))
      panelLocalX = Math.max(0, overlayWidth - width)
    }
    return {
      overlay,
      main: {
        x: 0,
        y: findOffset,
        width: roundNonNegative(panelLocalX),
        height: roundNonNegative(contentHeight - findOffset)
      },
      panel: {
        x: panelLocalX,
        y: 0,
        width: roundNonNegative(overlayWidth - panelLocalX),
        height: contentHeight
      },
      panelMode: 'open'
    }
  }
  const panelWidth = closedEdgeWidth(overlayWidth)
  const panelLocalX = Math.max(0, overlayWidth - panelWidth)
  return {
    overlay,
    main: {
      x: 0,
      y: findOffset,
      width: panelLocalX,
      height: roundNonNegative(contentHeight - findOffset)
    },
    panel: {
      x: panelLocalX,
      y: 0,
      width: panelWidth,
      height: contentHeight
    },
    panelMode: 'closed'
  }
}

function relativeRect(rect: Rect, overlay: Rect): Rect {
  const x = Math.max(0, Math.round(rect.x - overlay.x))
  const y = Math.max(0, Math.round(rect.y - overlay.y))
  const width = Math.max(0, Math.min(Math.round(rect.width), overlay.width - x))
  const height = Math.max(0, Math.min(Math.round(rect.height), overlay.height - y))
  return { x, y, width, height }
}

function roundedZones(layout: LayoutSnapshot, overlay: Rect, sidebarPosition: SidebarPosition): TabDropZones {
  const tab = layout.tab
  const mainAbs: Rect = { x: tab.x, y: tab.y, width: tab.width, height: tab.height }
  const openPanel = layout.targetRightWidth > 0 && !layout.rightClosing
  if (openPanel) {
    let panelAbs: Rect
    if (layout.panel) {
      panelAbs = layout.panel
    } else {
      const width = Math.min(Math.round(layout.targetRightWidth), Math.floor(tab.width * 0.5))
      if (sidebarPosition === 'right') {
        panelAbs = { x: tab.x, y: tab.y, width, height: tab.height }
      } else {
        panelAbs = { x: tab.x + tab.width - width, y: tab.y, width, height: tab.height }
      }
    }
    return {
      overlay,
      main: relativeRect(mainAbs, overlay),
      panel: relativeRect(panelAbs, overlay),
      panelMode: 'open'
    }
  }
  const panelWidth = closedEdgeWidth(tab.width)
  const panelAbs: Rect = { x: tab.x + tab.width - panelWidth, y: tab.y, width: panelWidth, height: tab.height }
  const mainAbsClosed: Rect = { ...mainAbs, width: Math.max(0, tab.width - panelWidth) }
  return {
    overlay,
    main: relativeRect(mainAbsClosed, overlay),
    panel: relativeRect(panelAbs, overlay),
    panelMode: 'closed'
  }
}
