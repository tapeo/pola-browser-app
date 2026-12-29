import { describe, expect, it } from 'vitest'

import { LayoutRegistry } from './layout'
import type { WindowInfo } from './layout'

function makeLayout(overrides?: Partial<WindowInfo>): LayoutRegistry {
  const layout = new LayoutRegistry()
  layout.setWindowProvider(() => ({ width: 1000, height: 800, htmlFullScreen: false, sidebarVisible: true, ...overrides }))
  layout.registerRegion('left', () => 260)
  layout.registerRegion('right', () => 300)
  layout.registerRegion('top', () => 40)
  return layout
}

describe('LayoutRegistry per window state', () => {
  it('keeps independent motion and holds for two windows', () => {
    const layout = new LayoutRegistry()
    let current = 1
    const infos: Record<number, WindowInfo> = {
      1: { width: 1000, height: 800, htmlFullScreen: false, sidebarVisible: true },
      2: { width: 800, height: 600, htmlFullScreen: false, sidebarVisible: false }
    }
    layout.setWindowProvider(() => infos[current]!)
    layout.registerRegion('left', () => 260)
    layout.setWindowContext({
      currentId: () => current,
      withWindow: (id, fn) => {
        const previous = current
        current = id
        try {
          return fn()
        } finally {
          current = previous
        }
      },
      ids: () => [1, 2]
    })
    const first = layout.compute()
    expect(first.tab.x).toBe(261)
    current = 2
    const second = layout.compute()
    expect(second.tab.x).toBe(0)
    layout.setSidebarHold('peek', true)
    expect(layout.isSidebarHeld()).toBe(true)
    current = 1
    expect(layout.isSidebarHeld()).toBe(false)
    expect(layout.compute().tab.x).toBe(261)
    current = 2
    expect(layout.compute().tab.x).toBe(261)
    layout.setSidebarHold('peek', false)
    expect(layout.compute().tab.x).toBe(0)
  })

  it('gives full screen only to the window that entered it', () => {
    const layout = new LayoutRegistry()
    let current = 1
    const fullScreen: Record<number, boolean> = { 1: false, 2: false }
    layout.setWindowProvider(() => ({
      width: 1000,
      height: 800,
      htmlFullScreen: fullScreen[current]!,
      sidebarVisible: true
    }))
    layout.registerRegion('left', () => 260)
    layout.setWindowContext({
      currentId: () => current,
      withWindow: (id, fn) => {
        const previous = current
        current = id
        try {
          return fn()
        } finally {
          current = previous
        }
      },
      ids: () => [1, 2]
    })
    expect(layout.compute().htmlFullScreen).toBe(false)
    current = 2
    fullScreen[2] = true
    expect(layout.compute().htmlFullScreen).toBe(true)
    expect(layout.compute().tab.x).toBe(0)
    current = 1
    expect(layout.compute().htmlFullScreen).toBe(false)
    expect(layout.compute().tab.x).toBe(261)
  })
})

describe('LayoutRegistry sidebar position', () => {
  it('keeps the sidebar on the left by default', () => {
    const layout = makeLayout()
    const snapshot = layout.compute()
    expect(snapshot.sidebarWidth).toBe(260)
    expect(snapshot.tab.x).toBe(261)
    expect(snapshot.panel?.x).toBe(700)
    expect(snapshot.tab.width).toBe(700 - 261 - 1)
  })

  it('mirrors sidebar and panel on the right', () => {
    const layout = makeLayout()
    layout.setSidebarPosition('right')
    const snapshot = layout.compute()
    expect(snapshot.sidebarWidth).toBe(260)
    expect(snapshot.panel?.x).toBe(1000 - 260 - 1 - 300)
    expect(snapshot.tab.x).toBe(0)
    expect(snapshot.tab.width).toBe(snapshot.panel!.x - 1)
  })

  it('uses the full width when the panel is closed on the right sidebar', () => {
    const layout = new LayoutRegistry()
    layout.setWindowProvider(() => ({ width: 1000, height: 800, htmlFullScreen: false, sidebarVisible: true }))
    layout.registerRegion('left', () => 260)
    layout.setSidebarPosition('right')
    const snapshot = layout.compute()
    expect(snapshot.tab.x).toBe(0)
    expect(snapshot.tab.width).toBe(1000 - 260 - 1)
  })
})

function makeLayoutWithoutPanel(overrides?: Partial<WindowInfo>): LayoutRegistry {
  const layout = new LayoutRegistry()
  layout.setWindowProvider(() => ({ width: 1000, height: 800, htmlFullScreen: false, sidebarVisible: true, ...overrides }))
  layout.registerRegion('left', () => 260)
  return layout
}

describe('LayoutRegistry hidden sidebar', () => {
  it('gives the whole width to the tab area when hidden on the left', () => {
    const layout = makeLayoutWithoutPanel({ sidebarVisible: false })
    const snapshot = layout.compute()
    expect(snapshot.sidebarWidth).toBe(0)
    expect(snapshot.tab.x).toBe(0)
    expect(snapshot.tab.width).toBe(1000)
  })

  it('gives the whole width to the tab area when hidden on the right', () => {
    const layout = makeLayoutWithoutPanel({ sidebarVisible: false })
    layout.setSidebarPosition('right')
    const snapshot = layout.compute()
    expect(snapshot.sidebarWidth).toBe(0)
    expect(snapshot.tab.x).toBe(0)
    expect(snapshot.tab.width).toBe(1000)
  })

  it('keeps the panel divider when hidden with the panel open on the left', () => {
    const layout = makeLayout({ sidebarVisible: false })
    const snapshot = layout.compute()
    expect(snapshot.tab.x).toBe(0)
    expect(snapshot.tab.width).toBe(1000 - 300 - 1)
    expect(snapshot.panel?.x).toBe(700)
  })

  it('keeps the panel divider when hidden with the panel open on the right', () => {
    const layout = makeLayout({ sidebarVisible: false })
    layout.setSidebarPosition('right')
    const snapshot = layout.compute()
    expect(snapshot.tab.x).toBe(0)
    expect(snapshot.tab.width).toBe(1000 - 300 - 1)
    expect(snapshot.panel?.x).toBe(700)
  })

  it('shows the sidebar while a hold is active', () => {
    const layout = makeLayout({ sidebarVisible: false })
    layout.setSidebarHold('webauthn', true)
    let snapshot = layout.compute()
    expect(snapshot.sidebarWidth).toBe(260)
    expect(snapshot.tab.x).toBe(261)
    layout.setSidebarHold('webauthn', false)
    snapshot = layout.compute()
    expect(snapshot.sidebarWidth).toBe(0)
    expect(snapshot.tab.x).toBe(0)
  })

  it('keeps the html fullscreen layout unchanged', () => {
    const layout = makeLayout({ sidebarVisible: false, htmlFullScreen: true })
    layout.setSidebarHold('webauthn', true)
    const snapshot = layout.compute()
    expect(snapshot.sidebarWidth).toBe(0)
    expect(snapshot.tab.x).toBe(0)
    expect(snapshot.tab.width).toBe(1000)
    expect(snapshot.tab.height).toBe(800)
  })
})

interface AnimatedLayout {
  layout: LayoutRegistry
  setSidebarVisible(value: boolean): void
  setLeftWidth(value: number): void
  setRightWidth(value: number): void
  setHtmlFullScreen(value: boolean): void
  advance(ms: number): void
}

function makeAnimatedLayout(sidebarVisible: boolean, rightWidth: number): AnimatedLayout {
  let visible = sidebarVisible
  let leftWidth = 260
  let right = rightWidth
  let fullScreen = false
  let now = 0
  let callback: (() => void) | null = null
  const layout = new LayoutRegistry()
  layout.setWindowProvider(() => ({ width: 1000, height: 800, htmlFullScreen: fullScreen, sidebarVisible: visible }))
  layout.registerRegion('left', () => leftWidth)
  layout.registerRegion('right', () => right)
  layout.configureMotion({
    now: () => now,
    schedule: (next) => {
      callback = next
      return () => {
        if (callback === next) {
          callback = null
        }
      }
    }
  })
  layout.refresh()
  return {
    layout,
    setSidebarVisible(value: boolean) {
      visible = value
    },
    setLeftWidth(value: number) {
      leftWidth = value
    },
    setRightWidth(value: number) {
      right = value
    },
    setHtmlFullScreen(value: boolean) {
      fullScreen = value
    },
    advance(ms: number) {
      now += ms
      const current = callback
      if (current) {
        current()
      }
    }
  }
}

describe('LayoutRegistry motion', () => {
  it('animates sidebar close and open when animate is true', () => {
    const subject = makeAnimatedLayout(true, 0)
    subject.setSidebarVisible(false)
    subject.layout.refresh({ animate: true })
    let snapshot = subject.layout.compute()
    expect(snapshot.sidebarAnimating).toBe(true)
    expect(snapshot.sidebarClosing).toBe(true)
    expect(snapshot.sidebarWidth).toBe(260)
    expect(snapshot.targetSidebarWidth).toBe(0)
    subject.advance(80)
    snapshot = subject.layout.compute()
    expect(snapshot.sidebarWidth).toBeGreaterThan(0)
    expect(snapshot.sidebarWidth).toBeLessThan(260)
    subject.advance(80)
    snapshot = subject.layout.compute()
    expect(snapshot.sidebarWidth).toBe(0)
    expect(snapshot.sidebarAnimating).toBe(false)
    expect(snapshot.sidebarClosing).toBe(false)

    subject.setSidebarVisible(true)
    subject.layout.refresh({ animate: true })
    snapshot = subject.layout.compute()
    expect(snapshot.sidebarAnimating).toBe(true)
    expect(snapshot.sidebarWidth).toBe(0)
    expect(snapshot.targetSidebarWidth).toBe(260)
    subject.advance(100)
    snapshot = subject.layout.compute()
    expect(snapshot.sidebarWidth).toBeGreaterThan(0)
    expect(snapshot.sidebarWidth).toBeLessThan(260)
    subject.advance(100)
    snapshot = subject.layout.compute()
    expect(snapshot.sidebarWidth).toBe(260)
    expect(snapshot.sidebarAnimating).toBe(false)
  })

  it('snaps a width drag while the sidebar is open', () => {
    const subject = makeAnimatedLayout(true, 0)
    subject.setLeftWidth(300)
    subject.layout.refresh()
    const snapshot = subject.layout.compute()
    expect(snapshot.sidebarWidth).toBe(300)
    expect(snapshot.sidebarAnimating).toBe(false)
  })

  it('animates a sidebar hold', () => {
    const subject = makeAnimatedLayout(false, 0)
    subject.layout.setSidebarHold('webauthn', true)
    let snapshot = subject.layout.compute()
    expect(snapshot.sidebarAnimating).toBe(true)
    expect(snapshot.sidebarWidth).toBe(0)
    expect(snapshot.targetSidebarWidth).toBe(260)
    subject.advance(200)
    snapshot = subject.layout.compute()
    expect(snapshot.sidebarWidth).toBe(260)
    expect(snapshot.sidebarAnimating).toBe(false)
  })

  it('snaps on html fullscreen', () => {
    const subject = makeAnimatedLayout(true, 0)
    subject.setSidebarVisible(false)
    subject.layout.refresh({ animate: true })
    subject.setHtmlFullScreen(true)
    subject.layout.refresh()
    const snapshot = subject.layout.compute()
    expect(snapshot.htmlFullScreen).toBe(true)
    expect(snapshot.sidebarWidth).toBe(0)
    expect(snapshot.sidebarAnimating).toBe(false)
    expect(snapshot.targetSidebarWidth).toBe(0)
  })

  it('snaps when the sidebar side flips', () => {
    const subject = makeAnimatedLayout(false, 0)
    subject.layout.setSidebarHold('webauthn', true)
    subject.layout.setSidebarPosition('right')
    const snapshot = subject.layout.compute()
    expect(subject.layout.getSidebarPosition()).toBe('right')
    expect(snapshot.sidebarWidth).toBe(260)
    expect(snapshot.targetSidebarWidth).toBe(260)
    expect(snapshot.sidebarAnimating).toBe(false)
  })

  it('keeps the panel view at full width while sliding from the right edge', () => {
    const subject = makeAnimatedLayout(true, 0)
    subject.setRightWidth(300)
    subject.layout.refresh({ animate: true })
    subject.advance(100)
    let snapshot = subject.layout.compute()
    expect(snapshot.rightAnimating).toBe(true)
    expect(snapshot.rightWidth).toBeGreaterThan(0)
    expect(snapshot.rightWidth).toBeLessThan(300)
    expect(snapshot.panelView?.width).toBe(300)
    subject.advance(100)
    snapshot = subject.layout.compute()
    expect(snapshot.rightWidth).toBe(300)
    expect(snapshot.rightAnimating).toBe(false)
    expect(snapshot.panelView?.width).toBe(300)
  })

  it('clips the panel view to the live width beside a right sidebar', () => {
    const subject = makeAnimatedLayout(true, 0)
    subject.layout.setSidebarPosition('right')
    subject.setRightWidth(300)
    subject.layout.refresh({ animate: true })
    subject.advance(100)
    let snapshot = subject.layout.compute()
    expect(snapshot.rightAnimating).toBe(true)
    expect(snapshot.rightWidth).toBeGreaterThan(0)
    expect(snapshot.rightWidth).toBeLessThan(300)
    expect(snapshot.panelView?.width).toBe(snapshot.rightWidth)
    subject.advance(100)
    snapshot = subject.layout.compute()
    expect(snapshot.rightWidth).toBe(300)
    expect(snapshot.panelView?.width).toBe(300)
  })
})

describe('LayoutRegistry chrome-top region', () => {
  it('offsets tabs, panel and panel view below chrome-top and collapses in html fullscreen', () => {
    const layout = makeLayout()
    layout.registerRegion('chrome-top', () => 32)
    const snapshot = layout.compute()
    expect(snapshot.chromeTop).toBe(32)
    expect(snapshot.topInset).toBe(72)
    expect(snapshot.tab.y).toBe(72)
    expect(snapshot.tab.height).toBe(728)
    expect(snapshot.panel?.y).toBe(32)
    expect(snapshot.panel?.height).toBe(768)
    expect(snapshot.panelView?.y).toBe(68)
    expect(snapshot.panelView?.height).toBe(732)

    layout.setWindowProvider(() => ({ width: 1000, height: 800, htmlFullScreen: true, sidebarVisible: true }))
    const fsSnapshot = layout.compute()
    expect(fsSnapshot.chromeTop).toBe(0)
    expect(fsSnapshot.topInset).toBe(0)
    expect(fsSnapshot.tab).toEqual({ x: 0, y: 0, width: 1000, height: 800 })
  })
})

function makeRoundedLayout(options?: { left?: number; right?: number; chromeTop?: number; find?: number }): LayoutRegistry {
  const layout = new LayoutRegistry()
  layout.setWindowProvider(() => ({ width: 1000, height: 800, htmlFullScreen: false, sidebarVisible: true }))
  layout.registerRegion('left', () => options?.left ?? 260)
  layout.registerRegion('right', () => options?.right ?? 300)
  layout.registerRegion('top', () => options?.find ?? 0)
  layout.registerRegion('chrome-top', () => options?.chromeTop ?? 0)
  layout.registerRegion('content-gutter', () => 8)
  layout.setContentRadius(10)
  return layout
}

describe('LayoutRegistry framed content', () => {
  it('keeps the flush geometry byte for byte when the option is off', () => {
    const layout = makeLayout()
    layout.setContentRadius(16)
    const snapshot = layout.compute()
    expect(snapshot.gutter).toBe(0)
    expect(snapshot.contentRadius).toBe(0)
    expect(snapshot.sidebarInset).toBe(261)
    expect(snapshot.tab).toEqual({ x: 261, y: 40, width: 438, height: 760 })
  })

  it('insets the page and panel on every side with the sidebar on the left', () => {
    const layout = makeRoundedLayout()
    const snapshot = layout.compute()
    expect(snapshot.gutter).toBe(8)
    expect(snapshot.contentRadius).toBe(10)
    expect(snapshot.sidebarInset).toBe(260)
    expect(snapshot.tab).toEqual({ x: 260, y: 8, width: 424, height: 784 })
    expect(snapshot.panel).toEqual({ x: 692, y: 0, width: 300, height: 792 })
    expect(snapshot.panelView).toEqual({ x: 692, y: 36, width: 300, height: 756 })
  })

  it('mirrors the rounded geometry with the sidebar on the right', () => {
    const layout = makeRoundedLayout()
    layout.setSidebarPosition('right')
    const snapshot = layout.compute()
    expect(snapshot.sidebarInset).toBe(260)
    expect(snapshot.tab).toEqual({ x: 8, y: 8, width: 424, height: 784 })
    expect(snapshot.panel).toEqual({ x: 440, y: 0, width: 300, height: 792 })
    expect(snapshot.panelView).toEqual({ x: 440, y: 36, width: 300, height: 756 })
  })

  it('keeps an 8 px frame around the page with the sidebar hidden', () => {
    const layout = new LayoutRegistry()
    layout.setWindowProvider(() => ({ width: 1000, height: 800, htmlFullScreen: false, sidebarVisible: false }))
    layout.registerRegion('left', () => 260)
    layout.registerRegion('content-gutter', () => 8)
    layout.setContentRadius(12)
    const left = layout.compute()
    expect(left.sidebarWidth).toBe(0)
    expect(left.sidebarInset).toBe(8)
    expect(left.tab).toEqual({ x: 8, y: 8, width: 984, height: 784 })
    layout.setSidebarPosition('right')
    const right = layout.compute()
    expect(right.sidebarInset).toBe(8)
    expect(right.tab).toEqual({ x: 8, y: 8, width: 984, height: 784 })
  })

  it('drops the top margin below the window chrome and keeps it with the find bar', () => {
    const chrome = makeRoundedLayout({ chromeTop: 32 })
    expect(chrome.compute().tab.y).toBe(32)
    expect(chrome.compute().tab.height).toBe(760)
    const find = makeRoundedLayout({ find: 40 })
    const snapshot = find.compute()
    expect(snapshot.topInset).toBe(40)
    expect(snapshot.tab.y).toBe(48)
    expect(snapshot.tab.height).toBe(744)
    expect(snapshot.panel?.y).toBe(0)
  })

  it('collapses the gutter and radius in html full screen', () => {
    const layout = makeRoundedLayout()
    layout.setWindowProvider(() => ({ width: 1000, height: 800, htmlFullScreen: true, sidebarVisible: true }))
    const snapshot = layout.compute()
    expect(snapshot.gutter).toBe(0)
    expect(snapshot.contentRadius).toBe(0)
    expect(snapshot.sidebarInset).toBe(0)
    expect(snapshot.tab).toEqual({ x: 0, y: 0, width: 1000, height: 800 })
  })

  it('keeps the geometry continuous while the sidebar and panel animate', () => {
    let now = 0
    let tick: (() => void) | null = null
    let visible = false
    let right = 0
    const layout = new LayoutRegistry()
    layout.setWindowProvider(() => ({ width: 1000, height: 800, htmlFullScreen: false, sidebarVisible: visible }))
    layout.registerRegion('left', () => 260)
    layout.registerRegion('right', () => right)
    layout.registerRegion('content-gutter', () => 8)
    layout.setContentRadius(10)
    layout.configureMotion({
      now: () => now,
      schedule: (next) => {
        tick = next
        return () => {
          if (tick === next) {
            tick = null
          }
        }
      }
    })
    const advance = (ms: number): void => {
      now += ms
      const next = tick as (() => void) | null
      if (next) {
        next()
      }
    }
    visible = true
    layout.refresh({ animate: true })
    expect(layout.compute().sidebarInset).toBe(8)
    advance(80)
    const mid = layout.compute()
    expect(mid.sidebarWidth).toBeGreaterThan(0)
    expect(mid.sidebarWidth).toBeLessThan(260)
    expect(mid.sidebarInset).toBe(Math.max(8, mid.sidebarWidth))
    expect(mid.tab.x).toBe(mid.sidebarInset)
    advance(400)
    const open = layout.compute()
    expect(open.sidebarWidth).toBe(260)
    right = 300
    layout.refresh({ animate: true })
    advance(100)
    const opened = layout.compute()
    expect(opened.rightWidth).toBeGreaterThan(0)
    expect(opened.rightWidth).toBeLessThan(300)
    expect(opened.panel?.x).toBe(1000 - 8 - (opened.panel?.width ?? 0))
    expect(opened.tab.x + opened.tab.width).toBe((opened.panel?.x ?? 0) - Math.min(8, opened.rightWidth))
  })

  it('keeps the frame with a square theme radius of zero', () => {
    const layout = makeRoundedLayout()
    layout.setContentRadius(0)
    const snapshot = layout.compute()
    expect(snapshot.gutter).toBe(8)
    expect(snapshot.contentRadius).toBe(0)
    expect(snapshot.tab.x).toBe(260)
    expect(snapshot.tab.y).toBe(8)
  })

  it('uses the panel gap for narrow panels', () => {
    const layout = makeRoundedLayout({ right: 4 })
    const snapshot = layout.compute()
    expect(snapshot.panel?.x).toBe(988)
    expect(snapshot.tab.width).toBe(992 - 260 - 4 - 4)
  })
})
