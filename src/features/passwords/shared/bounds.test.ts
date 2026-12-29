import { describe, expect, it } from 'vitest'
import {
  menuBounds,
  panelBounds,
  promptBounds,
  MENU_ROW_HEIGHT,
  MENU_PADDING,
  OVERLAY_SHADOW_INSET,
  PANEL_CHROME_HEIGHT,
  PANEL_MAX_HEIGHT,
  PANEL_MARGIN,
  PANEL_ROW_HEIGHT,
  PANEL_WIDTH,
  PROMPT_WIDTH,
  PROMPT_HEIGHT
} from './bounds'

const VIEWPORT = { x: 268, y: 0, width: 1000, height: 800 }

describe('password overlay bounds', () => {
  it('places the menu panel below the field when there is room', () => {
    const anchor = { x: 320, y: 100, width: 200, height: 30 }
    const bounds = menuBounds(anchor, VIEWPORT, 2)
    const panelX = bounds.x + OVERLAY_SHADOW_INSET.left
    const panelY = bounds.y + OVERLAY_SHADOW_INSET.top
    const panelHeight = 2 * MENU_ROW_HEIGHT + MENU_PADDING * 2
    expect(panelX).toBe(320)
    expect(panelY).toBe(134)
    expect(bounds.height).toBe(panelHeight + OVERLAY_SHADOW_INSET.top + OVERLAY_SHADOW_INSET.bottom)
    expect(bounds.width).toBe(320 + OVERLAY_SHADOW_INSET.left + OVERLAY_SHADOW_INSET.right)
  })

  it('flips the menu above the field near the bottom', () => {
    const anchor = { x: 320, y: 740, width: 200, height: 30 }
    const bounds = menuBounds(anchor, VIEWPORT, 2)
    const panelY = bounds.y + OVERLAY_SHADOW_INSET.top
    const panelHeight = 2 * MENU_ROW_HEIGHT + MENU_PADDING * 2
    expect(panelY).toBe(740 - 4 - panelHeight)
  })

  it('clamps the menu view inside the tab area with room for the shadow', () => {
    const bounds = menuBounds({ x: 4000, y: 100, width: 50, height: 30 }, VIEWPORT, 2)
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(VIEWPORT.x + VIEWPORT.width - 4)
    const left = menuBounds({ x: 0, y: 100, width: 50, height: 30 }, VIEWPORT, 2)
    expect(left.x).toBeGreaterThanOrEqual(VIEWPORT.x + 4)
  })

  it('centers the save prompt horizontally near the top of the tab area', () => {
    const bounds = promptBounds(VIEWPORT)
    expect(bounds.x + Math.round(bounds.width / 2)).toBe(VIEWPORT.x + Math.round(VIEWPORT.width / 2))
    expect(bounds.y).toBe(VIEWPORT.y + 16)
    expect(bounds.width).toBe(PROMPT_WIDTH + OVERLAY_SHADOW_INSET.left + OVERLAY_SHADOW_INSET.right)
    expect(bounds.height).toBe(PROMPT_HEIGHT + OVERLAY_SHADOW_INSET.top + OVERLAY_SHADOW_INSET.bottom)
  })

  it('keeps the full shadow inset of the save prompt in a narrow tab area', () => {
    const viewport = { x: 268, y: 0, width: 400, height: 800 }
    const bounds = promptBounds(viewport)
    expect(bounds.width).toBe(400)
    expect(bounds.x).toBe(viewport.x)
  })

  it('opens the password panel beside the field when it comes from one', () => {
    const anchor = { x: 320, y: 100, width: 200, height: 30 }
    const bounds = panelBounds(VIEWPORT, anchor, 2)
    const panelHeight = PANEL_CHROME_HEIGHT + 2 * PANEL_ROW_HEIGHT
    expect(bounds.x + OVERLAY_SHADOW_INSET.left).toBe(320)
    expect(bounds.y + OVERLAY_SHADOW_INSET.top).toBe(134)
    expect(bounds.height).toBe(panelHeight + OVERLAY_SHADOW_INSET.top + OVERLAY_SHADOW_INSET.bottom)
    expect(bounds.width).toBe(PANEL_WIDTH + OVERLAY_SHADOW_INSET.left + OVERLAY_SHADOW_INSET.right)
  })

  it('centers the password panel near the top without a field', () => {
    const bounds = panelBounds(VIEWPORT, null, 3)
    expect(bounds.x + Math.round(bounds.width / 2)).toBe(VIEWPORT.x + Math.round(VIEWPORT.width / 2))
    expect(bounds.y).toBe(VIEWPORT.y + PANEL_MARGIN)
    expect(bounds.height).toBe(
      PANEL_CHROME_HEIGHT + 3 * PANEL_ROW_HEIGHT + OVERLAY_SHADOW_INSET.top + OVERLAY_SHADOW_INSET.bottom
    )
  })

  it('flips the password panel above the field near the bottom and caps its height', () => {
    const anchor = { x: 320, y: 740, width: 200, height: 30 }
    const bounds = panelBounds(VIEWPORT, anchor, 20)
    const panelHeight = PANEL_MAX_HEIGHT
    expect(bounds.y + OVERLAY_SHADOW_INSET.top).toBe(740 - 4 - panelHeight)
  })
})
