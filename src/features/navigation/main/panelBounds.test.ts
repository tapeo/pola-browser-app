import { describe, expect, it } from 'vitest'
import type { LayoutSnapshot } from '@/shared/main/layout'
import {
  MAX_NEW_TAB_PANEL_HEIGHT,
  NEW_TAB_PANEL_HEIGHT,
  NEW_TAB_PANEL_WIDTH,
  NEW_TAB_SHADOW_INSET,
  newTabPanelBounds,
  newTabRegion
} from './panelBounds'

const HORIZONTAL_PAD = NEW_TAB_SHADOW_INSET.left + NEW_TAB_SHADOW_INSET.right
const VERTICAL_PAD = NEW_TAB_SHADOW_INSET.top + NEW_TAB_SHADOW_INSET.bottom
const WINDOW_WIDTH = 1830

function snapshot(overrides: Partial<LayoutSnapshot> = {}): LayoutSnapshot {
  const sidebarWidth = overrides.sidebarWidth ?? 269
  let sidebarInset = 0
  if (sidebarWidth > 0) {
    sidebarInset = sidebarWidth + (overrides.divider ?? 1)
  }
  return {
    windowWidth: WINDOW_WIDTH,
    windowHeight: 1000,
    sidebarWidth,
    rightWidth: 0,
    chromeTop: 0,
    topInset: 0,
    divider: 1,
    gutter: 0,
    contentRadius: 0,
    sidebarInset,
    tab: { x: 270, y: 0, width: 1560, height: 1000 },
    panel: null,
    panelView: null,
    htmlFullScreen: false,
    targetSidebarWidth: 269,
    sidebarProgress: 1,
    sidebarAnimating: false,
    sidebarClosing: false,
    targetRightWidth: 0,
    rightProgress: 0,
    rightAnimating: false,
    rightClosing: false,
    ...overrides
  }
}

describe('newTabRegion', () => {
  it('starts after the left sidebar', () => {
    expect(newTabRegion(snapshot(), 'left')).toEqual({ x: 270, width: 1560 })
  })

  it('runs to the right sidebar', () => {
    expect(newTabRegion(snapshot(), 'right')).toEqual({ x: 0, width: 1560 })
  })

  it('covers the whole window with the sidebar hidden', () => {
    expect(newTabRegion(snapshot({ sidebarWidth: 0 }), 'left')).toEqual({ x: 0, width: WINDOW_WIDTH })
  })
})

describe('newTabPanelBounds', () => {
  it('centers the panel on the window with the sidebar on the left', () => {
    const tab = { x: 270, y: 0, width: 1560, height: 1000 }
    const bounds = newTabPanelBounds(tab, { x: 270, width: 1560 }, WINDOW_WIDTH)
    expect(bounds.width).toBe(NEW_TAB_PANEL_WIDTH + HORIZONTAL_PAD)
    expect(bounds.height).toBe(NEW_TAB_PANEL_HEIGHT + VERTICAL_PAD)
    expect(Math.abs(bounds.x + bounds.width / 2 - WINDOW_WIDTH / 2)).toBeLessThanOrEqual(1)
    expect(bounds.x).toBeGreaterThanOrEqual(270)
  })

  it('centers the panel on the window with the sidebar on the right', () => {
    const tab = { x: 0, y: 0, width: 1560, height: 1000 }
    const bounds = newTabPanelBounds(tab, { x: 0, width: 1560 }, WINDOW_WIDTH)
    expect(Math.abs(bounds.x + bounds.width / 2 - WINDOW_WIDTH / 2)).toBeLessThanOrEqual(1)
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(1560)
  })

  it('centers the panel on the window with the sidebar hidden', () => {
    const tab = { x: 0, y: 0, width: WINDOW_WIDTH, height: 1000 }
    const bounds = newTabPanelBounds(tab, { x: 0, width: WINDOW_WIDTH }, WINDOW_WIDTH)
    expect(Math.abs(bounds.x + bounds.width / 2 - WINDOW_WIDTH / 2)).toBeLessThanOrEqual(1)
  })

  it('centers the panel on the window over the side panel', () => {
    const tab = { x: 284, y: 0, width: 682, height: 900 }
    const bounds = newTabPanelBounds(tab, { x: 284, width: 1192 }, 1476)
    expect(Math.abs(bounds.x + bounds.width / 2 - 1476 / 2)).toBeLessThanOrEqual(1)
    expect(bounds.x).toBeGreaterThanOrEqual(284)
    expect(bounds.x + bounds.width).toBeGreaterThan(tab.x + tab.width)
  })

  it('centers the panel on the window over the side panel with the sidebar on the right', () => {
    const tab = { x: 0, y: 0, width: 682, height: 900 }
    const bounds = newTabPanelBounds(tab, { x: 0, width: 1192 }, 1476)
    expect(Math.abs(bounds.x + bounds.width / 2 - 1476 / 2)).toBeLessThanOrEqual(1)
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(1192)
  })

  it('never covers the sidebar with the side panel open in a narrow window', () => {
    const tab = { x: 270, y: 0, width: 400, height: 800 }
    const bounds = newTabPanelBounds(tab, { x: 270, width: 830 }, 1100)
    expect(bounds.x).toBe(270)
    expect(bounds.width).toBe(NEW_TAB_PANEL_WIDTH + HORIZONTAL_PAD)
  })

  it('clamps the panel to the left sidebar edge in a narrow window', () => {
    const tab = { x: 270, y: 0, width: 830, height: 800 }
    const bounds = newTabPanelBounds(tab, { x: 270, width: 830 }, 1100)
    expect(bounds.x).toBe(270)
    expect(bounds.width).toBe(NEW_TAB_PANEL_WIDTH + HORIZONTAL_PAD)
  })

  it('clamps the panel to the right sidebar edge in a narrow window', () => {
    const tab = { x: 0, y: 0, width: 830, height: 800 }
    const bounds = newTabPanelBounds(tab, { x: 0, width: 830 }, 1100)
    expect(bounds.x + bounds.width).toBe(830)
  })

  it('shrinks the panel on narrow regions', () => {
    const tab = { x: 201, y: 0, width: 479, height: 440 }
    const bounds = newTabPanelBounds(tab, { x: 201, width: 479 }, 680)
    expect(bounds.width).toBeLessThan(NEW_TAB_PANEL_WIDTH + HORIZONTAL_PAD)
    expect(bounds.x).toBeGreaterThanOrEqual(201)
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(680)
  })

  it('keeps the view inside the tab rect vertically', () => {
    const tab = { x: 0, y: 40, width: 800, height: 120 }
    const bounds = newTabPanelBounds(tab, { x: 0, width: 800 }, 800)
    expect(bounds.y).toBeGreaterThanOrEqual(tab.y)
    expect(bounds.height).toBeLessThanOrEqual(tab.height)
  })

  it('grows the view with an explicit card height and keeps it centered', () => {
    const tab = { x: 269, y: 0, width: 1000, height: 800 }
    const windowWidth = tab.x + tab.width
    const bounds = newTabPanelBounds(tab, { x: tab.x, width: tab.width }, windowWidth, 300)
    expect(bounds.height).toBe(300 + VERTICAL_PAD)
    expect(bounds.y).toBeGreaterThanOrEqual(tab.y)
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(tab.y + tab.height)
    expect(Math.abs(bounds.x + bounds.width / 2 - windowWidth / 2)).toBeLessThanOrEqual(1)
  })

  it('clamps a tall card inside a short tab area', () => {
    const tab = { x: 269, y: 0, width: 1000, height: 300 }
    const bounds = newTabPanelBounds(tab, { x: tab.x, width: tab.width }, tab.x + tab.width, 560)
    expect(bounds.height).toBe(300)
    expect(bounds.y).toBe(tab.y)
  })

  it('aligns the card with the top inset and keeps the nominal card width', () => {
    const tab = { x: 269, y: 0, width: 1000, height: 800 }
    const bounds = newTabPanelBounds(tab, { x: tab.x, width: tab.width }, tab.x + tab.width)
    const cardTop = Math.min(96, Math.max(48, Math.round(tab.height * 0.12)))
    expect(bounds.y + NEW_TAB_SHADOW_INSET.top).toBe(tab.y + cardTop)
    expect(bounds.width - HORIZONTAL_PAD).toBe(NEW_TAB_PANEL_WIDTH)
    expect(bounds.height - VERTICAL_PAD).toBe(NEW_TAB_PANEL_HEIGHT)
  })

  it('clamps the card height to MAX_NEW_TAB_PANEL_HEIGHT', () => {
    const tab = { x: 0, y: 0, width: 1000, height: 1000 }
    const bounds = newTabPanelBounds(
      tab,
      { x: tab.x, width: tab.width },
      tab.x + tab.width,
      MAX_NEW_TAB_PANEL_HEIGHT + 300
    )
    expect(bounds.height).toBe(MAX_NEW_TAB_PANEL_HEIGHT + VERTICAL_PAD)
  })

  it('keeps the view inside very narrow regions', () => {
    const tab = { x: 100, y: 0, width: 280, height: 600 }
    const bounds = newTabPanelBounds(tab, { x: 100, width: 280 }, 380)
    expect(bounds.width).toBeLessThanOrEqual(280)
    expect(bounds.x).toBeGreaterThanOrEqual(100)
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(380)
  })
})
