import { describe, expect, it } from 'vitest'
import { PANEL_RESIZER_WIDTH } from '@/shared/common/constants'
import type { LayoutSnapshot } from '@/shared/main/layout'
import { panelResizerBounds, panelResizerShieldBounds } from './resizerBounds'

function layout(overrides: Partial<LayoutSnapshot> = {}): LayoutSnapshot {
  return {
    windowWidth: 1200,
    windowHeight: 800,
    sidebarWidth: 268,
    rightWidth: 0,
    chromeTop: 0,
    topInset: 0,
    divider: 1,
    gutter: 0,
    contentRadius: 0,
    sidebarInset: 269,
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

function openLayout(): LayoutSnapshot {
  const panel = { x: 800, y: 0, width: 400, height: 800 }
  return layout({
    rightWidth: 400,
    targetRightWidth: 400,
    rightProgress: 1,
    tab: { x: 269, y: 0, width: 530, height: 800 },
    panel,
    panelView: { x: 800, y: 36, width: 400, height: 764 }
  })
}

describe('panelResizerBounds', () => {
  it('sits on the divider and spans the full window height when the panel is open', () => {
    expect(panelResizerBounds(openLayout())).toEqual({
      x: 799,
      y: 0,
      width: PANEL_RESIZER_WIDTH,
      height: 800
    })
  })

  it('returns null when the panel is closed', () => {
    expect(panelResizerBounds(layout())).toBeNull()
  })

  it('returns null in html full screen', () => {
    expect(panelResizerBounds(layout({ htmlFullScreen: true }))).toBeNull()
  })

  it('returns null while the panel is animating', () => {
    expect(panelResizerBounds(layout({ rightWidth: 400, panel: { x: 800, y: 0, width: 400, height: 800 }, rightAnimating: true }))).toBeNull()
  })

  it('starts below the window top chrome when present', () => {
    expect(panelResizerBounds({ ...openLayout(), chromeTop: 32 })).toEqual({
      x: 799,
      y: 32,
      width: PANEL_RESIZER_WIDTH,
      height: 768
    })
  })
})

describe('panelResizerShieldBounds', () => {
  it('covers the whole window', () => {
    expect(panelResizerShieldBounds(openLayout())).toEqual({
      x: 0,
      y: 0,
      width: 1200,
      height: 800
    })
  })

  it('excludes the window top chrome when present', () => {
    expect(panelResizerShieldBounds({ ...openLayout(), chromeTop: 32 })).toEqual({
      x: 0,
      y: 32,
      width: 1200,
      height: 768
    })
  })
})
