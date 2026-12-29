import type { Rect } from './types'

export interface ContentFrameSource {
  windowWidth: number
  windowHeight: number
  sidebarWidth: number
  rightWidth: number
  chromeTop: number
  divider: number
  gutter: number
  contentRadius: number
  sidebarInset: number
  tab: Rect
  panel: Rect | null
  htmlFullScreen: boolean
}

export interface ContentFrame {
  gutter: number
  contentRadius: number
  sidebarInset: number
  tabLeft: number
  tabRight: number
  tabTop: number
  tabBottom: number
  panelRight: number
  panelGap: number
  resizerLine: number
}

/**
 * Derives the window-relative geometry the renderer needs from a layout
 * snapshot. One calculation for both layout-frame events and ViewState.
 */
export function contentFrame(source: ContentFrameSource): ContentFrame {
  const gutter = source.gutter
  const tab = source.tab
  const tabLeft = Math.max(0, tab.x)
  const tabRight = Math.max(0, source.windowWidth - tab.x - tab.width)
  const tabTop = Math.max(0, tab.y)
  const tabBottom = Math.max(0, source.windowHeight - tab.y - tab.height)
  let panelRight = 0
  let panelGap = 0
  let resizerLine = 0
  const panel = source.panel
  if (panel) {
    panelRight = Math.max(0, source.windowWidth - panel.x - panel.width)
    panelGap = gutter > 0 ? Math.min(gutter, source.rightWidth) : source.divider
    resizerLine = panel.x - (gutter > 0 ? panelGap / 2 : source.divider)
  }
  return {
    gutter,
    contentRadius: source.contentRadius,
    sidebarInset: source.sidebarInset,
    tabLeft,
    tabRight,
    tabTop,
    tabBottom,
    panelRight,
    panelGap,
    resizerLine: Math.max(0, resizerLine)
  }
}
