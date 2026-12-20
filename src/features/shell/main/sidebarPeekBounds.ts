import { CONTENT_DIVIDER, SIDEBAR_PEEK_CLOSE_DELAY_MS, SIDEBAR_PEEK_EDGE_WIDTH, SIDEBAR_PEEK_TOLERANCE } from '@/shared/common/constants'
import type { Rect, SidebarPosition } from '@/shared/common/types'
import type { LayoutSnapshot } from '@/shared/main/layout'

export interface ContentBounds {
  x: number
  y: number
  width: number
  height: number
}

export interface ScreenPoint {
  x: number
  y: number
}

export interface PeekEndInput {
  inside: boolean
  sidebarFocused: boolean
  outsideSince: number | null
  now: number
}

export interface PeekEndResult {
  end: boolean
  outsideSince: number | null
}

export function sidebarEdgeBounds(layout: LayoutSnapshot, position: SidebarPosition, eligible: boolean): Rect | null {
  if (!eligible || layout.sidebarWidth > 0) {
    return null
  }
  const top = Math.max(0, Math.min(layout.chromeTop, layout.windowHeight))
  const height = Math.max(0, layout.windowHeight - top)
  if (height <= 0) {
    return null
  }
  if (position === 'right') {
    return {
      x: layout.windowWidth - SIDEBAR_PEEK_EDGE_WIDTH,
      y: top,
      width: SIDEBAR_PEEK_EDGE_WIDTH,
      height
    }
  }
  return {
    x: 0,
    y: top,
    width: SIDEBAR_PEEK_EDGE_WIDTH,
    height
  }
}

export function isInPeekZone(cursor: ScreenPoint, contentBounds: ContentBounds, layout: LayoutSnapshot, position: SidebarPosition): boolean {
  const relativeY = cursor.y - contentBounds.y
  if (relativeY < layout.chromeTop || relativeY > contentBounds.height) {
    return false
  }
  const reach = Math.max(layout.sidebarWidth, layout.targetSidebarWidth) + CONTENT_DIVIDER + SIDEBAR_PEEK_TOLERANCE
  if (position === 'right') {
    const fromRight = contentBounds.width - (cursor.x - contentBounds.x)
    return fromRight >= 0 && fromRight <= reach
  }
  const fromLeft = cursor.x - contentBounds.x
  return fromLeft >= 0 && fromLeft <= reach
}

export function shouldEndPeek(input: PeekEndInput): PeekEndResult {
  if (input.inside || input.sidebarFocused) {
    return { end: false, outsideSince: null }
  }
  let outsideSince = input.outsideSince
  if (outsideSince === null) {
    outsideSince = input.now
  }
  return { end: input.now - outsideSince >= SIDEBAR_PEEK_CLOSE_DELAY_MS, outsideSince }
}
