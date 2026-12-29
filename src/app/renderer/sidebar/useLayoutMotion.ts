import { useLayoutEffect, useRef, useState } from 'react'
import type { LayoutFrameEvent, ViewState } from '@/shared/common/types'
import { useUiEvents } from '@/shared/renderer/pola'

export interface LayoutMotionState {
  sidebarMounted: boolean
  sidebarAnimating: boolean
  sidebarClosing: boolean
  panelMounted: boolean
  panelAnimating: boolean
  panelClosing: boolean
}

interface FrameGeometry {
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

function motionFromView(view: ViewState): LayoutMotionState {
  let sidebarMounted = view.sidebarShown
  let sidebarClosing = false
  if (view.sidebarAnimating) {
    sidebarMounted = true
    if (!view.sidebarShown) {
      sidebarClosing = true
    }
  }
  let panelMounted = view.panel.open
  let panelClosing = false
  if (view.panelAnimating) {
    panelMounted = true
    if (!view.panel.open) {
      panelClosing = true
    }
  }
  return {
    sidebarMounted,
    sidebarAnimating: view.sidebarAnimating,
    sidebarClosing,
    panelMounted,
    panelAnimating: view.panelAnimating,
    panelClosing
  }
}

function motionFromFrame(frame: LayoutFrameEvent): LayoutMotionState {
  let sidebarMounted = frame.targetSidebarWidth > 0
  if (frame.sidebarAnimating) {
    sidebarMounted = true
  }
  let panelMounted = frame.targetRightWidth > 0
  if (frame.rightAnimating) {
    panelMounted = true
  }
  return {
    sidebarMounted,
    sidebarAnimating: frame.sidebarAnimating,
    sidebarClosing: frame.sidebarClosing,
    panelMounted,
    panelAnimating: frame.rightAnimating,
    panelClosing: frame.rightClosing
  }
}

function sameMotion(left: LayoutMotionState, right: LayoutMotionState): boolean {
  return (
    left.sidebarMounted === right.sidebarMounted &&
    left.sidebarAnimating === right.sidebarAnimating &&
    left.sidebarClosing === right.sidebarClosing &&
    left.panelMounted === right.panelMounted &&
    left.panelAnimating === right.panelAnimating &&
    left.panelClosing === right.panelClosing
  )
}

function setVar(cache: Map<string, string>, root: CSSStyleDeclaration, name: string, value: string): void {
  if (cache.get(name) === value) {
    return
  }
  cache.set(name, value)
  root.setProperty(name, value)
}

function applyGeometry(cache: Map<string, string>, root: CSSStyleDeclaration, geometry: FrameGeometry): void {
  setVar(cache, root, '--content-gutter', `${geometry.gutter}px`)
  setVar(cache, root, '--content-frame-radius', `${geometry.contentRadius}px`)
  setVar(cache, root, '--sidebar-live-inset', `${geometry.sidebarInset}px`)
  setVar(cache, root, '--tab-live-left', `${geometry.tabLeft}px`)
  setVar(cache, root, '--tab-live-right', `${geometry.tabRight}px`)
  setVar(cache, root, '--tab-live-top', `${geometry.tabTop}px`)
  setVar(cache, root, '--tab-live-bottom', `${geometry.tabBottom}px`)
  setVar(cache, root, '--panel-live-right', `${geometry.panelRight}px`)
  setVar(cache, root, '--panel-live-gap', `${geometry.panelGap}px`)
  setVar(cache, root, '--panel-resizer-line', `${geometry.resizerLine}px`)
}

function applyViewVars(view: ViewState, cache: Map<string, string>): void {
  const root = document.documentElement.style
  const sidebarWidth = view.settings.sidebarWidth
  const panelWidth = view.panel.width
  const chromeTop = view.htmlFullScreen ? 0 : (view.windowChromeTop ?? 0)
  setVar(cache, root, '--window-top-chrome', `${chromeTop}px`)
  setVar(cache, root, '--sidebar-width', `${sidebarWidth}px`)
  setVar(cache, root, '--panel-width', `${panelWidth}px`)
  let sidebarLive = 0
  if (view.sidebarShown) {
    sidebarLive = sidebarWidth
  }
  let panelLive = 0
  if (view.panel.open) {
    panelLive = panelWidth
  }
  setVar(cache, root, '--sidebar-live-width', `${sidebarLive}px`)
  setVar(cache, root, '--panel-live-width', `${panelLive}px`)
  let sidebarProgress = 0
  if (sidebarLive > 0) {
    sidebarProgress = 1
  }
  setVar(cache, root, '--sidebar-content-opacity', `${0.25 + 0.75 * sidebarProgress}`)
  let panelProgress = 0
  if (panelLive > 0) {
    panelProgress = 1
  }
  setVar(cache, root, '--panel-content-opacity', `${0.25 + 0.75 * panelProgress}`)
  applyGeometry(cache, root, view.contentFrame)
}

function applyFrameVars(frame: LayoutFrameEvent, cache: Map<string, string>): void {
  const root = document.documentElement.style
  setVar(cache, root, '--sidebar-live-width', `${frame.sidebarWidth}px`)
  setVar(cache, root, '--panel-live-width', `${frame.rightWidth}px`)
  setVar(cache, root, '--sidebar-content-opacity', `${0.25 + 0.75 * frame.sidebarProgress}`)
  setVar(cache, root, '--panel-content-opacity', `${0.25 + 0.75 * frame.rightProgress}`)
  applyGeometry(cache, root, frame)
}

export function useLayoutMotion(view: ViewState): LayoutMotionState {
  const [motion, setMotion] = useState<LayoutMotionState>(() => motionFromView(view))
  const varsCache = useRef<Map<string, string>>(new Map())

  useLayoutEffect(() => {
    const root = document.documentElement.style
    const cache = varsCache.current
    setVar(cache, root, '--sidebar-width', `${view.settings.sidebarWidth}px`)
    setVar(cache, root, '--panel-width', `${view.panel.width}px`)
    if (!view.sidebarAnimating && !view.panelAnimating) {
      applyViewVars(view, cache)
      const next = motionFromView(view)
      setMotion((previous) => {
        if (sameMotion(previous, next)) {
          return previous
        }
        return next
      })
    }
  }, [view])

  useUiEvents((event) => {
    if (event.type !== 'layout-frame') {
      return
    }
    const frame = event as LayoutFrameEvent
    applyFrameVars(frame, varsCache.current)
    const next = motionFromFrame(frame)
    setMotion((previous) => {
      if (sameMotion(previous, next)) {
        return previous
      }
      return next
    })
  })

  return motion
}
