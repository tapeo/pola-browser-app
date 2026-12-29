import { CONTENT_DIVIDER, PANEL_HEADER_HEIGHT, SIDEBAR_MOTION_CLOSE_MS, SIDEBAR_MOTION_OPEN_MS } from '@/shared/common/constants'
import type { Rect } from '@/shared/common/types'
import { LayoutMotionController, type LayoutMotionOptions, type MotionTrackName } from './layoutMotion'

export interface WindowInfo {
  width: number
  height: number
  htmlFullScreen: boolean
  sidebarVisible: boolean
}

export interface LayoutSnapshot {
  windowWidth: number
  windowHeight: number
  sidebarWidth: number
  rightWidth: number
  chromeTop: number
  topInset: number
  divider: number
  gutter: number
  contentRadius: number
  sidebarInset: number
  tab: Rect
  panel: Rect | null
  panelView: Rect | null
  htmlFullScreen: boolean
  targetSidebarWidth: number
  sidebarProgress: number
  sidebarAnimating: boolean
  sidebarClosing: boolean
  targetRightWidth: number
  rightProgress: number
  rightAnimating: boolean
  rightClosing: boolean
}

export type WindowInfoProvider = () => WindowInfo

export type SidebarPosition = 'left' | 'right'

export interface LayoutWindowContext {
  currentId: () => number
  withWindow: <T>(id: number, fn: () => T) => T
  ids: () => number[]
}

interface LayoutWindowState {
  holds: Set<string>
  motion: LayoutMotionController
  cacheEnabled: boolean
  cachedSnapshot: LayoutSnapshot | null
}

interface DesiredWidths {
  sidebar: number
  sidebarSpan: number
  panel: number
}

export class LayoutRegistry {
  private regions = new Map<string, () => number>()
  private sidebarPosition: SidebarPosition = 'left'
  private contentRadius = 10
  private windowProvider: WindowInfoProvider = () => ({ width: 1200, height: 800, htmlFullScreen: false, sidebarVisible: true })
  private listeners = new Set<() => void>()
  private beforeGet: (() => void) | null = null
  private windowContext: LayoutWindowContext | null = null
  private states = new Map<number, LayoutWindowState>()
  private motionOptions: LayoutMotionOptions = {}
  private motionEnabled = false

  setWindowProvider(provider: WindowInfoProvider): void {
    this.windowProvider = provider
  }

  setWindowContext(context: LayoutWindowContext | null): void {
    this.windowContext = context
  }

  setBeforeGet(hook: () => void): void {
    this.beforeGet = hook
  }

  configureMotion(options?: LayoutMotionOptions): void {
    this.motionEnabled = true
    this.motionOptions = { ...this.motionOptions, ...options }
    for (const [id, state] of this.states) {
      state.motion.configure({
        ...this.motionOptions,
        onFrame: () => this.emitFor(id)
      })
    }
  }

  stopMotion(): void {
    for (const state of this.states.values()) {
      state.motion.stop()
    }
  }

  registerRegion(name: string, provider: () => number): void {
    this.regions.set(name, provider)
  }

  setSidebarPosition(position: SidebarPosition): void {
    if (this.sidebarPosition === position) {
      return
    }
    this.sidebarPosition = position
    this.forEachWindow((id) => {
      this.syncMotionFor(id, false, true)
      this.emitFor(id)
    })
  }

  getSidebarPosition(): SidebarPosition {
    return this.sidebarPosition
  }

  setContentRadius(radius: number): void {
    let next = 10
    if (Number.isFinite(radius) && radius >= 0) {
      next = Math.round(radius)
    }
    if (this.contentRadius === next) {
      return
    }
    this.contentRadius = next
    this.forEachWindow((id) => {
      this.emitFor(id)
    })
  }

  setSidebarHold(owner: string, held: boolean): void {
    const state = this.state()
    let changed = false
    if (held) {
      if (!state.holds.has(owner)) {
        state.holds.add(owner)
        changed = true
      }
    } else if (state.holds.delete(owner)) {
      changed = true
    }
    if (changed) {
      this.refresh({ animate: true })
    }
  }

  isSidebarHeld(): boolean {
    return this.state().holds.size > 0
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  refresh(options?: { animate?: boolean }): void {
    this.forEachWindow((id) => {
      this.syncMotionFor(id, options?.animate === true, false)
      this.emitFor(id)
    })
  }

  compute(): LayoutSnapshot {
    const state = this.state()
    if (state.cacheEnabled && state.cachedSnapshot) {
      return state.cachedSnapshot
    }
    return this.computeSnapshot()
  }

  private get currentId(): number {
    return this.windowContext?.currentId() ?? 0
  }

  private windowIds(): number[] {
    const ids = this.windowContext?.ids() ?? []
    if (ids.length === 0) {
      return [this.currentId]
    }
    if (!ids.includes(this.currentId)) {
      return [...ids, this.currentId]
    }
    return ids
  }

  private withWindow<T>(id: number, fn: () => T): T {
    if (this.windowContext) {
      return this.windowContext.withWindow(id, fn)
    }
    return fn()
  }

  private forEachWindow(fn: (id: number) => void): void {
    for (const id of this.windowIds()) {
      this.withWindow(id, () => fn(id))
    }
  }

  private state(): LayoutWindowState {
    const id = this.currentId
    let state = this.states.get(id)
    if (!state) {
      state = {
        holds: new Set(),
        motion: new LayoutMotionController({
          ...this.motionOptions,
          onFrame: () => this.emitFor(id)
        }),
        cacheEnabled: false,
        cachedSnapshot: null
      }
      this.states.set(id, state)
    }
    return state
  }

  private computeSnapshot(): LayoutSnapshot {
    if (this.beforeGet) {
      this.beforeGet()
    }
    const info = this.windowProvider()
    const state = this.state()
    const motion = state.motion
    const holds = state.holds
    const width = info.width
    const height = info.height
    if (info.htmlFullScreen) {
      motion.snap('sidebar', 0, 0)
      motion.snap('panel', 0, 0)
      return {
        windowWidth: width,
        windowHeight: height,
        sidebarWidth: 0,
        rightWidth: 0,
        chromeTop: 0,
        topInset: 0,
        divider: 0,
        gutter: 0,
        contentRadius: 0,
        sidebarInset: 0,
        tab: { x: 0, y: 0, width, height },
        panel: null,
        panelView: null,
        htmlFullScreen: true,
        targetSidebarWidth: 0,
        sidebarProgress: 0,
        sidebarAnimating: false,
        sidebarClosing: false,
        targetRightWidth: 0,
        rightProgress: 0,
        rightAnimating: false,
        rightClosing: false
      }
    }
    const desired = this.desiredWidths(info, holds)
    this.syncTrack('sidebar', desired.sidebar, desired.sidebarSpan, false)
    this.syncTrack('panel', desired.panel, desired.panel, false)
    const sidebarWidth = motion.value('sidebar')
    const rightWidth = motion.value('panel')
    const panelSpan = motion.fullSpan('panel')
    const chromeTop = Math.min(this.regionValue('chrome-top'), height)
    const findTop = this.regionValue('top')
    const topInset = Math.min(chromeTop + findTop, height)
    const panelHeight = Math.max(0, height - chromeTop)
    const divider = CONTENT_DIVIDER
    const gutter = this.regionValue('content-gutter')
    const contentRadius = gutter > 0 ? this.contentRadius : 0
    let sidebarInset = 0
    if (gutter > 0) {
      sidebarInset = Math.max(gutter, sidebarWidth)
    } else if (sidebarWidth > 0) {
      sidebarInset = sidebarWidth + divider
    }
    const topMargin = gutter > 0 && chromeTop === 0 ? gutter : 0
    const bottomMargin = gutter
    const panelGap = gutter > 0 ? Math.min(gutter, rightWidth) : divider
    const motionFields = this.motionFields(motion)
    if (this.sidebarPosition === 'right') {
      let contentLeft = gutter
      let contentRight = width - sidebarInset
      let panel: Rect | null = null
      let panelView: Rect | null = null
      if (rightWidth > 0) {
        const panelWidth = rightWidth
        const panelX = contentRight - panelWidth
        panel = {
          x: panelX,
          y: chromeTop,
          width: panelWidth,
          height: Math.max(0, panelHeight - bottomMargin)
        }
        let viewWidth = rightWidth
        if (sidebarWidth === 0) {
          viewWidth = Math.max(rightWidth, panelSpan)
        }
        panelView = {
          x: panel.x,
          y: chromeTop + PANEL_HEADER_HEIGHT,
          width: viewWidth,
          height: Math.max(0, panel.height - PANEL_HEADER_HEIGHT)
        }
        contentRight = panelX - panelGap
      }
      const tabX = contentLeft
      const tabY = topInset + topMargin
      const tab: Rect = {
        x: tabX,
        y: tabY,
        width: Math.max(0, contentRight - contentLeft),
        height: Math.max(0, height - tabY - bottomMargin)
      }
      return {
        windowWidth: width,
        windowHeight: height,
        sidebarWidth,
        rightWidth,
        chromeTop,
        topInset,
        divider,
        gutter,
        contentRadius,
        sidebarInset,
        tab,
        panel,
        panelView,
        htmlFullScreen: false,
        ...motionFields
      }
    }
    let contentLeft = sidebarInset
    let contentRight = width - gutter
    let panel: Rect | null = null
    let panelView: Rect | null = null
    if (rightWidth > 0) {
      const panelWidth = rightWidth
      const panelX = contentRight - panelWidth
      panel = {
        x: panelX,
        y: chromeTop,
        width: panelWidth,
        height: Math.max(0, panelHeight - bottomMargin)
      }
      const viewWidth = Math.max(rightWidth, panelSpan)
      panelView = {
        x: panel.x,
        y: chromeTop + PANEL_HEADER_HEIGHT,
        width: viewWidth,
        height: Math.max(0, panel.height - PANEL_HEADER_HEIGHT)
      }
      contentRight = panelX - panelGap
    }
    const tabX = contentLeft
    const tabY = topInset + topMargin
    const tab: Rect = {
      x: tabX,
      y: tabY,
      width: Math.max(0, contentRight - contentLeft),
      height: Math.max(0, height - tabY - bottomMargin)
    }
    return {
      windowWidth: width,
      windowHeight: height,
      sidebarWidth,
      rightWidth,
      chromeTop,
      topInset,
      divider,
      gutter,
      contentRadius,
      sidebarInset,
      tab,
      panel,
      panelView,
      htmlFullScreen: false,
      ...motionFields
    }
  }

  private desiredWidths(info: WindowInfo, holds: Set<string> = this.state().holds): DesiredWidths {
    if (info.htmlFullScreen) {
      return { sidebar: 0, sidebarSpan: 0, panel: 0 }
    }
    const sidebarSpan = this.regionValue('left')
    let sidebar = 0
    if (info.sidebarVisible || holds.size > 0) {
      sidebar = sidebarSpan
    }
    const panel = this.regionValue('right')
    return { sidebar, sidebarSpan, panel }
  }

  private syncMotion(animate: boolean, forceSnap: boolean): void {
    const state = this.state()
    const info = this.windowProvider()
    if (info.htmlFullScreen || forceSnap) {
      const desired = this.desiredWidths(info, state.holds)
      state.motion.snap('sidebar', desired.sidebar, desired.sidebarSpan)
      state.motion.snap('panel', desired.panel, desired.panel)
      return
    }
    const desired = this.desiredWidths(info, state.holds)
    const allow = animate && this.motionEnabled
    this.syncTrack('sidebar', desired.sidebar, desired.sidebarSpan, allow)
    this.syncTrack('panel', desired.panel, desired.panel, allow)
  }

  private syncMotionFor(id: number, animate: boolean, forceSnap: boolean): void {
    this.withWindow(id, () => this.syncMotion(animate, forceSnap))
  }

  private syncTrack(name: MotionTrackName, target: number, spanHint: number, allow: boolean): void {
    const motion = this.state().motion
    const current = motion.value(name)
    const currentTarget = motion.target(name)
    if (motion.isAnimating(name)) {
      if (currentTarget !== target) {
        if (allow) {
          const base = target > current ? SIDEBAR_MOTION_OPEN_MS : SIDEBAR_MOTION_CLOSE_MS
          motion.retarget(name, target, spanHint, base)
          return
        }
        motion.snap(name, target, spanHint)
      }
      return
    }
    if (current === target && currentTarget === target) {
      if (spanHint > 0) {
        motion.updateSpan(name, spanHint)
      }
      return
    }
    if (allow) {
      const base = target > current ? SIDEBAR_MOTION_OPEN_MS : SIDEBAR_MOTION_CLOSE_MS
      motion.retarget(name, target, spanHint, base)
      return
    }
    motion.snap(name, target, spanHint)
  }

  private motionFields(motion: LayoutMotionController): Pick<
    LayoutSnapshot,
    | 'targetSidebarWidth'
    | 'sidebarProgress'
    | 'sidebarAnimating'
    | 'sidebarClosing'
    | 'targetRightWidth'
    | 'rightProgress'
    | 'rightAnimating'
    | 'rightClosing'
  > {
    return {
      targetSidebarWidth: motion.target('sidebar'),
      sidebarProgress: motion.progress('sidebar'),
      sidebarAnimating: motion.isAnimating('sidebar'),
      sidebarClosing: motion.isClosing('sidebar'),
      targetRightWidth: motion.target('panel'),
      rightProgress: motion.progress('panel'),
      rightAnimating: motion.isAnimating('panel'),
      rightClosing: motion.isClosing('panel')
    }
  }

  private emitFor(id: number): void {
    this.withWindow(id, () => {
      const state = this.state()
      const previousEnabled = state.cacheEnabled
      const previousSnapshot = state.cachedSnapshot
      state.cacheEnabled = true
      state.cachedSnapshot = null
      try {
        for (const listener of [...this.listeners]) {
          listener()
        }
      } finally {
        state.cacheEnabled = previousEnabled
        state.cachedSnapshot = previousSnapshot
      }
    })
  }

  private regionValue(name: string): number {
    const provider = this.regions.get(name)
    if (!provider) {
      return 0
    }
    const value = provider()
    if (!Number.isFinite(value) || value < 0) {
      return 0
    }
    return Math.round(value)
  }
}
