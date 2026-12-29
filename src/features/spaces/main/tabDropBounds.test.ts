import { describe, expect, it } from 'vitest'
import type { Rect } from '@/shared/common/types'
import type { LayoutSnapshot } from '@/shared/main/layout'
import { tabDropBounds } from './tabDropBounds'

function snapshot(overrides: Partial<LayoutSnapshot> = {}): LayoutSnapshot {
  const sidebarWidth = overrides.sidebarWidth ?? 268
  const divider = overrides.divider ?? 1
  let sidebarInset = 0
  if (sidebarWidth > 0) {
    sidebarInset = sidebarWidth + divider
  }
  return {
    windowWidth: 1200,
    windowHeight: 800,
    sidebarWidth,
    rightWidth: 0,
    chromeTop: 0,
    topInset: 0,
    divider,
    gutter: 0,
    contentRadius: 0,
    sidebarInset,
    tab: { x: 269, y: 0, width: 931, height: 800 },
    panel: null,
    panelView: null,
    htmlFullScreen: false,
    targetSidebarWidth: 268,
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

function panelRect(width: number, x: number): Rect {
  return { x, y: 0, width, height: 800 }
}

describe('tabDropBounds', () => {
  it('is hidden in HTML fullscreen and for empty windows', () => {
    expect(tabDropBounds(snapshot({ htmlFullScreen: true }), 'left')).toBeNull()
    expect(tabDropBounds(snapshot({ windowWidth: 0 }), 'left')).toBeNull()
    expect(tabDropBounds(snapshot({ windowHeight: 0 }), 'right')).toBeNull()
  })

  it('covers the content area on the right edge with the panel closed (left sidebar)', () => {
    const zones = tabDropBounds(snapshot(), 'left')
    expect(zones).toEqual({
      overlay: { x: 269, y: 0, width: 931, height: 800 },
      main: { x: 0, y: 0, width: 698, height: 800 },
      panel: { x: 698, y: 0, width: 233, height: 800 },
      panelMode: 'closed'
    })
  })

  it('places the closed edge at the right of the content with a right sidebar', () => {
    const zones = tabDropBounds(snapshot(), 'right')
    expect(zones).toEqual({
      overlay: { x: 0, y: 0, width: 931, height: 800 },
      main: { x: 0, y: 0, width: 698, height: 800 },
      panel: { x: 698, y: 0, width: 233, height: 800 },
      panelMode: 'closed'
    })
  })

  it('covers the full window when the sidebar is hidden', () => {
    const zones = tabDropBounds(snapshot({ sidebarWidth: 0 }), 'left')
    expect(zones?.overlay).toEqual({ x: 0, y: 0, width: 1200, height: 800 })
    expect(zones?.panel).toEqual({ x: 940, y: 0, width: 260, height: 800 })
    expect(zones?.main).toEqual({ x: 0, y: 0, width: 940, height: 800 })
  })

  it('caps the closed edge on narrow windows', () => {
    const zones = tabDropBounds(snapshot({ windowWidth: 280, sidebarWidth: 0, divider: 0 }), 'left')
    expect(zones?.overlay).toEqual({ x: 0, y: 0, width: 280, height: 800 })
    expect(zones?.panel).toEqual({ x: 168, y: 0, width: 112, height: 800 })
    expect(zones?.main.width).toBe(168)
  })

  it('leaves no gap at the divider when the panel is open (left sidebar)', () => {
    const zones = tabDropBounds(
      snapshot({ rightWidth: 400, targetRightWidth: 400, panel: panelRect(400, 800) }),
      'left'
    )
    expect(zones?.panelMode).toBe('open')
    expect(zones?.panel).toEqual({ x: 531, y: 0, width: 400, height: 800 })
    expect(zones?.main).toEqual({ x: 0, y: 0, width: 531, height: 800 })
  })

  it('keeps the open panel zone at the right of the content with a right sidebar', () => {
    const zones = tabDropBounds(
      snapshot({ rightWidth: 400, targetRightWidth: 400, panel: panelRect(400, 531) }),
      'right'
    )
    expect(zones?.overlay).toEqual({ x: 0, y: 0, width: 931, height: 800 })
    expect(zones?.panel).toEqual({ x: 531, y: 0, width: 400, height: 800 })
    expect(zones?.main).toEqual({ x: 0, y: 0, width: 531, height: 800 })
  })

  it('handles the first animation frame when the panel view is still missing', () => {
    const zones = tabDropBounds(snapshot({ targetRightWidth: 400, panel: null }), 'left')
    expect(zones?.panelMode).toBe('open')
    expect(zones?.panel).toEqual({ x: 531, y: 0, width: 400, height: 800 })
    expect(zones?.main.width).toBe(531)
  })

  it('treats a closing panel as closed', () => {
    const zones = tabDropBounds(
      snapshot({ rightWidth: 200, targetRightWidth: 0, rightClosing: true, panel: panelRect(200, 1000) }),
      'left'
    )
    expect(zones?.panelMode).toBe('closed')
    expect(zones?.overlay).toEqual({ x: 269, y: 0, width: 931, height: 800 })
    expect(zones?.panel).toEqual({ x: 698, y: 0, width: 233, height: 800 })
  })

  it('respects the find bar top inset', () => {
    const zones = tabDropBounds(snapshot({ topInset: 40 }), 'left')
    expect(zones?.main).toEqual({ x: 0, y: 40, width: 698, height: 760 })
    expect(zones?.panel).toEqual({ x: 698, y: 0, width: 233, height: 800 })
  })

  it('starts the overlay below the window top chrome and offsets find bar locally', () => {
    const zones = tabDropBounds(snapshot({ chromeTop: 32, topInset: 72 }), 'left')
    expect(zones?.overlay).toEqual({ x: 269, y: 32, width: 931, height: 768 })
    expect(zones?.main).toEqual({ x: 0, y: 40, width: 698, height: 728 })
    expect(zones?.panel).toEqual({ x: 698, y: 0, width: 233, height: 768 })
  })
})
