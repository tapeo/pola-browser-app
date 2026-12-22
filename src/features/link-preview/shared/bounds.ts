import type { Rect } from '@/shared/common/types'

export const PREVIEW_CARD_MAX_WIDTH = 1120
export const PREVIEW_SIDE_MIN = 48

/**
 * Rect of the preview page inside the tab area. The page is centered and leaves
 * a margin on each side for the overlay buttons and the dimmed backdrop.
 */
export function previewCardRect(tab: Rect): Rect {
  const width = Math.max(0, tab.width)
  const height = Math.max(0, tab.height)
  if (width <= 0 || height <= 0) {
    return { x: tab.x, y: tab.y, width: 0, height: 0 }
  }
  const side = Math.max(Math.min(PREVIEW_SIDE_MIN, Math.floor(width / 4)), Math.min(Math.round(width * 0.1), Math.floor(width / 3)))
  let cardWidth = Math.max(0, width - side * 2)
  cardWidth = Math.min(cardWidth, PREVIEW_CARD_MAX_WIDTH)
  const x = tab.x + Math.round((width - cardWidth) / 2)
  return {
    x,
    y: tab.y,
    width: cardWidth,
    height
  }
}

/** Rect of the preview page relative to the tab area origin. */
export function previewCardRelativeRect(tab: Rect): Rect | null {
  const card = previewCardRect(tab)
  if (card.width <= 0 || card.height <= 0) {
    return null
  }
  return {
    x: card.x - tab.x,
    y: card.y - tab.y,
    width: card.width,
    height: card.height
  }
}
