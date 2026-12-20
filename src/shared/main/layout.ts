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

interface DesiredWidths {
  sidebar: number
  sidebarSpan: number
  panel: number
}

export class LayoutRegistry {
  private regions = new Map<string, () => number>()
  private sidebarHolds = new Set<string>()
  private sidebarPosition: SidebarPosition = 'left'
  private windowProvider: WindowInfoProvider = () => ({ width: 1200, height: 800, htmlFullScreen: false, sidebarVisible: true })
  private listeners = new Set<() => void>()
  private beforeGet: (() => void) | null = null
  private cacheEnabled = false
  private cachedSnapshot: LayoutSnapshot | null = null
  private motion = new LayoutMotionController({ onFrame: () => this.emit() })
  private motionEnabled = false

  setWindowProvider(provider: WindowInfoProvider): void {
    this.windowProvider = provider
  }

  setBeforeGet(hook: () => void): void {
    this.beforeGet = hook
  }

  configureMotion(options?: LayoutMotionOptions): void {
    this.motionEnabled = true
    this.motion.configure({
      now: options?.now,
      schedule: options?.schedule,
      isInstant: options?.isInstant,
      onFrame: () => this.emit()
    })
  }

  stopMotion(): void {
    this.motion.stop()
  }

  registerRegion(name: string, provider: () => number): void {
    this.regions.set(name, provider)
  }

  setSidebarPosition(position: SidebarPosition): void {
    if (this.sidebarPosition === position) {
      return
    }
    this.sidebarPosition = position
    this.syncMotion(false, true)
    this.emit()
  }

  getSidebarPosition(): SidebarPosition {
    return this.sidebarPosition
  }

  setSidebarHold(owner: string, held: boolean): void {
    let changed = false
    if (held) {
      if (!this.sidebarHolds.has(owner)) {
        this.sidebarHolds.add(owner)
        changed = true
      }
    } else if (this.sidebarHolds.delete(owner)) {
      changed = true
    }
    if (changed) {
      this.refresh({ animate: true })
    }
  }

  isSidebarHeld(): boolean {
    return this.sidebarHolds.size > 0
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  refresh(options?: { animate?: boolean }): void {
    this.syncMotion(options?.animate === true, false)
    this.emit()
  }

  compute(): LayoutSnapshot {
    if (this.cacheEnabled && this.cachedSnapshot) {
      return this.cachedSnapshot
    }
    const snapshot = this.computeSnapshot()
    if (this.cacheEnabled) {
      this.cachedSnapshot = snapshot
    }
    return snapshot
  }

  private computeSnapshot(): LayoutSnapshot {
    if (this.beforeGet) {
      this.beforeGet()
    }
    const info = this.windowProvider()
    const width = info.width
    const height = info.height
    if (info.htmlFullScreen) {
      this.motion.snap('sidebar', 0, 0)
      this.motion.snap('panel', 0, 0)
      return {
        windowWidth: width,
        windowHeight: height,
        sidebarWidth: 0,
        rightWidth: 0,
        chromeTop: 0,
        topInset: 0,
        divider: 0,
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
    const desired = this.desiredWidths(info)
    this.syncTrack('sidebar', desired.sidebar, desired.sidebarSpan, false)
    this.syncTrack('panel', desired.panel, desired.panel, false)
    const sidebarWidth = this.motion.value('sidebar')
    const rightWidth = this.motion.value('panel')
    const panelSpan = this.motion.fullSpan('panel')
    const chromeTop = Math.min(this.regionValue('chrome-top'), height)
    const findTop = this.regionValue('top')
    const topInset = Math.min(chromeTop + findTop, height)
    const panelHeight = Math.max(0, height - chromeTop)
    const divider = CONTENT_DIVIDER
    const motionFields = this.motionFields()
    if (this.sidebarPosition === 'right') {
      let contentLeft = 0
      let contentRight = width - sidebarWidth
      if (sidebarWidth > 0) {
        contentRight = width - sidebarWidth - divider
      }
      let panel: Rect | null = null
      let panelView: Rect | null = null
      if (rightWidth > 0) {
        contentRight = contentRight - rightWidth - divider
        panel = { x: contentRight + divider, y: chromeTop, width: rightWidth, height: panelHeight }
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
      }
      const tabWidth = Math.max(0, contentRight - contentLeft)
      const tabHeight = Math.max(0, height - topInset)
      const tab: Rect = { x: contentLeft, y: topInset, width: tabWidth, height: tabHeight }
      return {
        windowWidth: width,
        windowHeight: height,
        sidebarWidth,
        rightWidth,
        chromeTop,
        topInset,
        divider,
        tab,
        panel,
        panelView,
        htmlFullScreen: false,
        ...motionFields
      }
    }
    let contentLeft = 0
    if (sidebarWidth > 0) {
      contentLeft = sidebarWidth + divider
    }
    let contentRight = width
    let panel: Rect | null = null
    let panelView: Rect | null = null
    if (rightWidth > 0) {
      contentRight = width - rightWidth - divider
      panel = { x: width - rightWidth, y: chromeTop, width: rightWidth, height: panelHeight }
      const viewWidth = Math.max(rightWidth, panelSpan)
      panelView = {
        x: panel.x,
        y: chromeTop + PANEL_HEADER_HEIGHT,
        width: viewWidth,
        height: Math.max(0, panel.height - PANEL_HEADER_HEIGHT)
      }
    }
    const tabWidth = Math.max(0, contentRight - contentLeft)
    const tabHeight = Math.max(0, height - topInset)
    const tab: Rect = {
      x: contentLeft,
      y: topInset,
      width: tabWidth,
      height: tabHeight
    }
    return {
      windowWidth: width,
      windowHeight: height,
      sidebarWidth,
      rightWidth,
      chromeTop,
      topInset,
      divider,
      tab,
      panel,
      panelView,
      htmlFullScreen: false,
      ...motionFields
    }
  }

  private desiredWidths(info: WindowInfo): DesiredWidths {
    if (info.htmlFullScreen) {
      return { sidebar: 0, sidebarSpan: 0, panel: 0 }
    }
    const sidebarSpan = this.regionValue('left')
    let sidebar = 0
    if (info.sidebarVisible || this.sidebarHolds.size > 0) {
      sidebar = sidebarSpan
    }
    const panel = this.regionValue('right')
    return { sidebar, sidebarSpan, panel }
  }

  private syncMotion(animate: boolean, forceSnap: boolean): void {
    const info = this.windowProvider()
    if (info.htmlFullScreen || forceSnap) {
      const desired = this.desiredWidths(info)
      this.motion.snap('sidebar', desired.sidebar, desired.sidebarSpan)
      this.motion.snap('panel', desired.panel, desired.panel)
      return
    }
    const desired = this.desiredWidths(info)
    const allow = animate && this.motionEnabled
    this.syncTrack('sidebar', desired.sidebar, desired.sidebarSpan, allow)
    this.syncTrack('panel', desired.panel, desired.panel, allow)
  }

  private syncTrack(name: MotionTrackName, target: number, spanHint: number, allow: boolean): void {
    const current = this.motion.value(name)
    const currentTarget = this.motion.target(name)
    if (this.motion.isAnimating(name)) {
      if (currentTarget !== target) {
        if (allow) {
          const base = target > current ? SIDEBAR_MOTION_OPEN_MS : SIDEBAR_MOTION_CLOSE_MS
          this.motion.retarget(name, target, spanHint, base)
          return
        }
        this.motion.snap(name, target, spanHint)
      }
      return
    }
    if (current === target && currentTarget === target) {
      if (spanHint > 0) {
        this.motion.updateSpan(name, spanHint)
      }
      return
    }
    if (allow) {
      const base = target > current ? SIDEBAR_MOTION_OPEN_MS : SIDEBAR_MOTION_CLOSE_MS
      this.motion.retarget(name, target, spanHint, base)
      return
    }
    this.motion.snap(name, target, spanHint)
  }

  private motionFields(): Pick<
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
      targetSidebarWidth: this.motion.target('sidebar'),
      sidebarProgress: this.motion.progress('sidebar'),
      sidebarAnimating: this.motion.isAnimating('sidebar'),
      sidebarClosing: this.motion.isClosing('sidebar'),
      targetRightWidth: this.motion.target('panel'),
      rightProgress: this.motion.progress('panel'),
      rightAnimating: this.motion.isAnimating('panel'),
      rightClosing: this.motion.isClosing('panel')
    }
  }

  private emit(): void {
    const previousEnabled = this.cacheEnabled
    const previousSnapshot = this.cachedSnapshot
    this.cacheEnabled = true
    this.cachedSnapshot = null
    try {
      for (const listener of [...this.listeners]) {
        listener()
      }
    } finally {
      this.cacheEnabled = previousEnabled
      this.cachedSnapshot = previousSnapshot
    }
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
