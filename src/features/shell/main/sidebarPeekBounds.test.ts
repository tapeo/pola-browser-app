import { describe, expect, it } from 'vitest'
import { SIDEBAR_PEEK_CLOSE_DELAY_MS, SIDEBAR_PEEK_EDGE_WIDTH, SIDEBAR_PEEK_TOLERANCE } from '@/shared/common/constants'
import { isInPeekZone, shouldEndPeek, sidebarEdgeBounds } from './sidebarPeekBounds'
import type { LayoutSnapshot } from '@/shared/main/layout'

function makeLayout(sidebarWidth: number, targetSidebarWidth = sidebarWidth, chromeTop = 0): LayoutSnapshot {
  return {
    windowWidth: 1000,
    windowHeight: 800,
    sidebarWidth,
    rightWidth: 0,
    chromeTop,
    topInset: chromeTop,
    divider: 1,
    gutter: 0,
    contentRadius: 0,
    sidebarInset: sidebarWidth > 0 ? sidebarWidth + 1 : 0,
    tab: { x: sidebarWidth, y: chromeTop, width: 1000 - sidebarWidth, height: 800 - chromeTop },
    panel: null,
    panelView: null,
    htmlFullScreen: false,
    targetSidebarWidth,
    sidebarProgress: 1,
    sidebarAnimating: false,
    sidebarClosing: false,
    targetRightWidth: 0,
    rightProgress: 0,
    rightAnimating: false,
    rightClosing: false
  }
}

function makeContentBounds(): { x: number; y: number; width: number; height: number } {
  return { x: 100, y: 50, width: 1000, height: 800 }
}

describe('sidebarEdgeBounds', () => {
  it('places the strip on the left edge when the sidebar is on the left', () => {
    const bounds = sidebarEdgeBounds(makeLayout(0), 'left', true)
    expect(bounds).toEqual({ x: 0, y: 0, width: SIDEBAR_PEEK_EDGE_WIDTH, height: 800 })
  })

  it('places the strip on the right edge when the sidebar is on the right', () => {
    const bounds = sidebarEdgeBounds(makeLayout(0), 'right', true)
    expect(bounds).toEqual({ x: 1000 - SIDEBAR_PEEK_EDGE_WIDTH, y: 0, width: SIDEBAR_PEEK_EDGE_WIDTH, height: 800 })
  })

  it('returns null while the sidebar is shown', () => {
    expect(sidebarEdgeBounds(makeLayout(260), 'left', true)).toBeNull()
    expect(sidebarEdgeBounds(makeLayout(260), 'right', true)).toBeNull()
  })

  it('returns null when not eligible', () => {
    expect(sidebarEdgeBounds(makeLayout(0), 'left', false)).toBeNull()
    expect(sidebarEdgeBounds(makeLayout(0), 'right', false)).toBeNull()
  })

  it('starts below the window top chrome when present', () => {
    expect(sidebarEdgeBounds(makeLayout(0, 0, 32), 'left', true)).toEqual({
      x: 0,
      y: 32,
      width: SIDEBAR_PEEK_EDGE_WIDTH,
      height: 768
    })
    expect(sidebarEdgeBounds(makeLayout(0, 0, 32), 'right', true)).toEqual({
      x: 1000 - SIDEBAR_PEEK_EDGE_WIDTH,
      y: 32,
      width: SIDEBAR_PEEK_EDGE_WIDTH,
      height: 768
    })
  })
})

describe('isInPeekZone', () => {
  const bounds = makeContentBounds()

  it('counts the left edge and the tolerance', () => {
    expect(isInPeekZone({ x: 100, y: 200 }, bounds, makeLayout(0), 'left')).toBe(true)
    expect(isInPeekZone({ x: 100 + 1 + SIDEBAR_PEEK_TOLERANCE, y: 200 }, bounds, makeLayout(0), 'left')).toBe(true)
  })

  it('rejects points outside the tolerance and the window horizontally', () => {
    expect(isInPeekZone({ x: 100 + 1 + SIDEBAR_PEEK_TOLERANCE + 1, y: 200 }, bounds, makeLayout(0), 'left')).toBe(false)
    expect(isInPeekZone({ x: 99, y: 200 }, bounds, makeLayout(0), 'left')).toBe(false)
  })

  it('rejects points outside the window vertically', () => {
    expect(isInPeekZone({ x: 100, y: 49 }, bounds, makeLayout(0), 'left')).toBe(false)
    expect(isInPeekZone({ x: 100, y: 851 }, bounds, makeLayout(0), 'left')).toBe(false)
    expect(isInPeekZone({ x: 100, y: 70 }, bounds, makeLayout(0, 0, 32), 'left')).toBe(false)
    expect(isInPeekZone({ x: 100, y: 82 }, bounds, makeLayout(0, 0, 32), 'left')).toBe(true)
  })

  it('covers the revealed sidebar width while peeking', () => {
    expect(isInPeekZone({ x: 100 + 260, y: 200 }, bounds, makeLayout(260), 'left')).toBe(true)
  })

  it('covers the target width during an opening peek animation', () => {
    expect(isInPeekZone({ x: 100 + 200, y: 200 }, bounds, makeLayout(100, 260), 'left')).toBe(true)
    expect(isInPeekZone({ x: 1100 - 200, y: 200 }, bounds, makeLayout(100, 260), 'right')).toBe(true)
  })

  it('mirrors the right side', () => {
    expect(isInPeekZone({ x: 1100, y: 200 }, bounds, makeLayout(0), 'right')).toBe(true)
    expect(isInPeekZone({ x: 1100 - 1 - SIDEBAR_PEEK_TOLERANCE, y: 200 }, bounds, makeLayout(0), 'right')).toBe(true)
    expect(isInPeekZone({ x: 1100 - 1 - SIDEBAR_PEEK_TOLERANCE - 1, y: 200 }, bounds, makeLayout(0), 'right')).toBe(false)
    expect(isInPeekZone({ x: 100, y: 200 }, bounds, makeLayout(0), 'right')).toBe(false)
  })
})

describe('shouldEndPeek', () => {
  it('resets while inside', () => {
    expect(shouldEndPeek({ inside: true, sidebarFocused: false, outsideSince: 100, now: 1000 })).toEqual({ end: false, outsideSince: null })
  })

  it('resets while the sidebar is focused', () => {
    expect(shouldEndPeek({ inside: false, sidebarFocused: true, outsideSince: 100, now: 1000 })).toEqual({ end: false, outsideSince: null })
  })

  it('starts the timer on the first outside tick and does not end before the delay', () => {
    const first = shouldEndPeek({ inside: false, sidebarFocused: false, outsideSince: null, now: 1000 })
    expect(first).toEqual({ end: false, outsideSince: 1000 })
    const beforeDelay = shouldEndPeek({
      inside: false,
      sidebarFocused: false,
      outsideSince: first.outsideSince,
      now: 1000 + SIDEBAR_PEEK_CLOSE_DELAY_MS - 1
    })
    expect(beforeDelay).toEqual({ end: false, outsideSince: 1000 })
  })

  it('ends at the delay', () => {
    expect(shouldEndPeek({ inside: false, sidebarFocused: false, outsideSince: 1000, now: 1000 + SIDEBAR_PEEK_CLOSE_DELAY_MS })).toEqual({
      end: true,
      outsideSince: 1000
    })
  })
})
