import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { motionDurationMs, motionEasing, prefersReducedMotion } from '@/shared/renderer/ui/motion'
import {
  createSpaceSwipeState,
  feedSpaceSwipe,
  finishSpaceSwipe,
  isWheelWheelSample,
  startsSpaceSwipe,
  SWIPE_IDLE_MS,
  SWIPE_WHEEL_COOLDOWN_MS,
  type SpaceSwipeDirection,
  type SpaceSwipeInput,
  type SpaceSwipeState
} from '../shared/spaceSwipe'
import { getDraggingFolder, getDraggingTab } from './drag'
import { SpaceScroll } from './SpaceScroll'
import { SpaceTree } from './SpaceTree'

interface Props {
  view: ViewState
}

interface Transition {
  from: string
  to: string
  direction: SpaceSwipeDirection
  startOffset: number
  animations: Animation[]
  animationDone: boolean
  failed: boolean
  finalizing: boolean
}

const TRANSITION_TIMEOUT_MS = 2500
const SETTLE_BACK_MS = 160
const SWIPE_MOTION_MS = 250
const SWIPE_EASING = 'cubic-bezier(0.32, 0.72, 0, 1)'

function spaceActiveTabId(view: ViewState, spaceId: string): string | null {
  if (spaceId === view.activeSpaceId) {
    return view.activeTabId
  }
  const candidate = view.activeTabIdBySpace[spaceId]
  if (!candidate) {
    return null
  }
  const placement = view.placements[candidate]
  if (!placement) {
    return null
  }
  if (placement.kind === 'essential' || placement.spaceId === spaceId) {
    return candidate
  }
  return null
}

function horizontallyScrollable(node: Element, boundary: Element): boolean {
  let current: Element | null = node
  while (current && current !== boundary) {
    if (current instanceof HTMLElement) {
      const style = getComputedStyle(current)
      const scrollable = style.overflowX === 'auto' || style.overflowX === 'scroll'
      if (scrollable && current.scrollWidth > current.clientWidth + 1) {
        return true
      }
    }
    current = current.parentElement
  }
  return false
}

function sidebarFieldFocused(): boolean {
  const active = document.activeElement
  if (!(active instanceof HTMLElement)) {
    return false
  }
  if (!active.closest('[data-region="sidebar"]')) {
    return false
  }
  if (active.classList.contains('inline-input') || active.classList.contains('strip-inline-input')) {
    return true
  }
  return active.closest('.space-rename-popover') !== null
}

function overlayOpen(): boolean {
  const selector = '.space-create-scrim, .space-create-modal, .space-rename-popover, .ui-emoji-popover, [role="menu"]'
  return document.querySelector(selector) !== null
}

function gestureBlocked(): boolean {
  if (getDraggingTab() !== null || getDraggingFolder() !== null) {
    return true
  }
  if (sidebarFieldFocused()) {
    return true
  }
  return overlayOpen()
}

function paneTransform(x: number): string {
  return `translate3d(${x}px, 0px, 0px)`
}

export function SpacePager({ view }: Props) {
  const pagerRef = useRef<HTMLDivElement | null>(null)
  const paneRefs = useRef(new Map<string, HTMLDivElement>())
  const scrollMemory = useRef(new Map<string, number>())
  const viewRef = useRef(view)
  const swipeRef = useRef<SpaceSwipeState>(createSpaceSwipeState())
  const offsetRef = useRef(0)
  const releaseTimer = useRef<number | null>(null)
  const transitionTimer = useRef<number | null>(null)
  const transitionRef = useRef<Transition | null>(null)
  const settlingRef = useRef(false)
  const settleFinishRef = useRef<(() => void) | null>(null)
  const wheelReadyAtRef = useRef(0)
  const previousActiveRef = useRef(view.activeSpaceId)
  const handlersRef = useRef<{ wheel: (event: WheelEvent) => void; release: () => void }>({
    wheel: () => undefined,
    release: () => undefined
  })
  const [panes, setPanes] = useState<string[]>(() => [view.activeSpaceId])
  const [transitioning, setTransitioning] = useState(false)

  const pagerWidth = (): number => {
    const element = pagerRef.current
    if (!element) {
      return 1
    }
    return Math.max(1, element.clientWidth)
  }

  const applyOffset = (offset: number): void => {
    const width = pagerWidth()
    const current = viewRef.current
    const activeIndex = current.spaces.findIndex((item) => item.id === current.activeSpaceId)
    for (const [spaceId, pane] of paneRefs.current) {
      const index = current.spaces.findIndex((item) => item.id === spaceId)
      if (index < 0) {
        continue
      }
      pane.style.transform = paneTransform((index - activeIndex) * width - offset)
    }
  }

  const clearReleaseTimer = (): void => {
    if (releaseTimer.current !== null) {
      window.clearTimeout(releaseTimer.current)
      releaseTimer.current = null
    }
  }

  const clearTransitionTimer = (): void => {
    if (transitionTimer.current !== null) {
      window.clearTimeout(transitionTimer.current)
      transitionTimer.current = null
    }
  }

  const settleToRest = (fromOffset: number, animated: boolean): void => {
    const element = pagerRef.current
    const current = viewRef.current
    const activeIndex = current.spaces.findIndex((item) => item.id === current.activeSpaceId)
    const width = pagerWidth()
    let duration = 0
    if (animated && fromOffset !== 0 && element && !prefersReducedMotion()) {
      duration = motionDurationMs('--duration-fast', element, SETTLE_BACK_MS)
    }
    let easing = 'ease'
    if (element) {
      easing = motionEasing('--ease-swift', element, 'ease')
    }
    const animations: Animation[] = []
    for (const [spaceId, pane] of paneRefs.current) {
      const index = current.spaces.findIndex((item) => item.id === spaceId)
      if (index < 0) {
        continue
      }
      const end = paneTransform((index - activeIndex) * width)
      pane.style.transform = end
      if (duration <= 0) {
        continue
      }
      const start = paneTransform((index - activeIndex) * width - fromOffset)
      animations.push(pane.animate([{ transform: start }, { transform: end }], { duration, easing }))
    }
    offsetRef.current = 0
    settlingRef.current = animations.length > 0
    let settled = false
    const finish = (): void => {
      if (settled) {
        return
      }
      settled = true
      settlingRef.current = false
      settleFinishRef.current = null
      for (const animation of animations) {
        animation.cancel()
      }
      for (const [spaceId, pane] of paneRefs.current) {
        if (spaceId === viewRef.current.activeSpaceId) {
          pane.style.transform = ''
        }
      }
      setPanes([viewRef.current.activeSpaceId])
    }
    if (animations.length === 0) {
      finish()
      return
    }
    settleFinishRef.current = finish
    Promise.all(animations.map((animation) => animation.finished.catch(() => undefined))).then(finish)
  }

  const completeTransition = (record: Transition): void => {
    record.finalizing = true
    clearTransitionTimer()
    for (const animation of record.animations) {
      animation.cancel()
    }
    const width = pagerWidth()
    const targetPane = paneRefs.current.get(record.to)
    if (targetPane) {
      targetPane.style.transform = ''
    }
    const fromPane = paneRefs.current.get(record.from)
    if (fromPane) {
      let step = 1
      if (record.direction === 'prev') {
        step = -1
      }
      fromPane.style.transform = paneTransform(-step * width)
    }
    transitionRef.current = null
    offsetRef.current = 0
    if (swipeRef.current.wheel) {
      swipeRef.current = createSpaceSwipeState()
    }
    setTransitioning(false)
    setPanes([record.to])
  }

  const maybeFinalize = (): void => {
    const record = transitionRef.current
    if (!record || record.failed || record.finalizing) {
      return
    }
    if (!record.animationDone) {
      return
    }
    if (viewRef.current.activeSpaceId !== record.to) {
      return
    }
    completeTransition(record)
  }

  const failTransition = (record: Transition): void => {
    if (transitionRef.current !== record) {
      return
    }
    transitionRef.current = null
    record.failed = true
    clearTransitionTimer()
    for (const animation of record.animations) {
      animation.cancel()
    }
    setTransitioning(false)
    swipeRef.current = createSpaceSwipeState()
    offsetRef.current = 0
    const current = viewRef.current
    if (current.activeSpaceId !== record.from) {
      for (const pane of paneRefs.current.values()) {
        pane.style.transform = ''
      }
      setPanes([current.activeSpaceId])
      return
    }
    settleToRest(record.startOffset, true)
  }

  const abortTransition = (activeId: string): void => {
    const record = transitionRef.current
    if (!record) {
      return
    }
    transitionRef.current = null
    clearTransitionTimer()
    for (const animation of record.animations) {
      animation.cancel()
    }
    setTransitioning(false)
    swipeRef.current = createSpaceSwipeState()
    offsetRef.current = 0
    for (const pane of paneRefs.current.values()) {
      pane.style.transform = ''
    }
    setPanes([activeId])
  }

  const startTransition = (direction: SpaceSwipeDirection, fromOffset: number, animated: boolean): void => {
    const current = viewRef.current
    const activeId = current.activeSpaceId
    const activeIndex = current.spaces.findIndex((item) => item.id === activeId)
    let step = 1
    if (direction === 'prev') {
      step = -1
    }
    const targetIndex = activeIndex + step
    if (activeIndex < 0 || targetIndex < 0 || targetIndex >= current.spaces.length) {
      settleToRest(fromOffset, animated)
      return
    }
    if (transitionRef.current) {
      return
    }
    const targetId = current.spaces[targetIndex].id
    const width = pagerWidth()
    const record: Transition = {
      from: activeId,
      to: targetId,
      direction,
      startOffset: fromOffset,
      animations: [],
      animationDone: false,
      failed: false,
      finalizing: false
    }
    transitionRef.current = record
    setTransitioning(true)
    let targetPane = paneRefs.current.get(targetId)
    let canAnimate = animated && !prefersReducedMotion()
    if (canAnimate && targetPane === undefined) {
      flushSync(() => {
        setPanes([activeId, targetId])
      })
      targetPane = paneRefs.current.get(targetId)
    }
    if (targetPane === undefined) {
      canAnimate = false
    }
    if (canAnimate) {
      const endOffset = step * width
      for (const paneId of [record.from, record.to]) {
        const pane = paneRefs.current.get(paneId)
        if (!pane) {
          continue
        }
        const index = current.spaces.findIndex((item) => item.id === paneId)
        const start = paneTransform((index - activeIndex) * width - fromOffset)
        const end = paneTransform((index - activeIndex) * width - endOffset)
        pane.style.transform = end
        record.animations.push(
          pane.animate([{ transform: start }, { transform: end }], { duration: SWIPE_MOTION_MS, easing: SWIPE_EASING })
        )
      }
    }
    if (canAnimate) {
      setPanes([record.from, record.to])
      Promise.all(record.animations.map((animation) => animation.finished.catch(() => undefined))).then(() => {
        if (transitionRef.current !== record) {
          return
        }
        record.animationDone = true
        maybeFinalize()
      })
    } else {
      record.animationDone = true
    }
    transitionTimer.current = window.setTimeout(() => {
      if (transitionRef.current === record && !record.finalizing) {
        failTransition(record)
      }
    }, TRANSITION_TIMEOUT_MS)
    void invoke('spaces.activate', { spaceId: targetId }).then((result) => {
      if (!result.ok) {
        failTransition(record)
      }
    }).catch(() => {
      failTransition(record)
    })
    maybeFinalize()
  }

  const release = (): void => {
    clearReleaseTimer()
    const state = swipeRef.current
    if (state.phase !== 'following') {
      return
    }
    if (state.step) {
      swipeRef.current = createSpaceSwipeState()
      return
    }
    const current = viewRef.current
    const activeIndex = current.spaces.findIndex((item) => item.id === current.activeSpaceId)
    const canPrev = activeIndex > 0
    const canNext = activeIndex >= 0 && activeIndex < current.spaces.length - 1
    const outcome = finishSpaceSwipe(state, {
      now: performance.now(),
      pageWidth: pagerWidth(),
      canNext,
      canPrev
    })
    swipeRef.current = outcome.state
    if (outcome.target) {
      startTransition(outcome.target, offsetRef.current, true)
      return
    }
    settleToRest(offsetRef.current, true)
  }

  const scheduleRelease = (): void => {
    clearReleaseTimer()
    releaseTimer.current = window.setTimeout(() => {
      releaseTimer.current = null
      handlersRef.current.release()
    }, SWIPE_IDLE_MS)
  }

  const applyFollowing = (state: SpaceSwipeState, offset: number): void => {
    scheduleRelease()
    if (!state.step && state.distance !== 0) {
      let direction = 1
      if (state.distance < 0) {
        direction = -1
      }
      const current = viewRef.current
      const activeIndex = current.spaces.findIndex((item) => item.id === current.activeSpaceId)
      const neighborIndex = activeIndex + direction
      if (activeIndex >= 0 && neighborIndex >= 0 && neighborIndex < current.spaces.length) {
        const neighborId = current.spaces[neighborIndex].id
        const activeId = current.activeSpaceId
        setPanes((existing) => {
          if (existing.includes(neighborId)) {
            return existing
          }
          return [activeId, neighborId]
        })
      }
    }
    offsetRef.current = offset
    applyOffset(offset)
  }

  const onWheel = (event: WheelEvent): void => {
    const element = pagerRef.current
    if (!element) {
      return
    }
    if (event.ctrlKey) {
      return
    }
    const legacy = event as WheelEvent & { wheelDeltaX?: number; wheelDeltaY?: number }
    let deltaX = event.deltaX
    let deltaY = event.deltaY
    let wheelDeltaX = legacy.wheelDeltaX ?? 0
    if (event.shiftKey && deltaX === 0 && deltaY !== 0) {
      deltaX = deltaY
      deltaY = 0
      wheelDeltaX = legacy.wheelDeltaY ?? 0
    }
    const horizontal = Math.abs(deltaX) > Math.abs(deltaY)
    const sidebar = element.closest('[data-region="sidebar"]')
    const target = event.target instanceof Element ? event.target : null
    let blocked = false
    if (target && sidebar && horizontallyScrollable(target, sidebar)) {
      blocked = true
    }
    const current = viewRef.current
    const activeIndex = current.spaces.findIndex((item) => item.id === current.activeSpaceId)
    if (activeIndex < 0 || current.spaces.length <= 1) {
      blocked = true
    }
    if (gestureBlocked()) {
      blocked = true
    }
    const canPrev = activeIndex > 0
    const canNext = activeIndex >= 0 && activeIndex < current.spaces.length - 1
    const now = event.timeStamp
    const input: SpaceSwipeInput = {
      deltaX,
      deltaY,
      wheelDeltaX,
      now,
      mode: event.deltaMode,
      pageWidth: pagerWidth(),
      reducedMotion: prefersReducedMotion(),
      blocked,
      canNext,
      canPrev
    }
    const wheelSample = isWheelWheelSample(event.deltaMode, wheelDeltaX, deltaX)
    const record = transitionRef.current
    if (record) {
      if (wheelSample) {
        event.preventDefault()
        return
      }
      const viewTarget = viewRef.current.activeSpaceId === record.to
      const starts = startsSpaceSwipe(swipeRef.current, input)
      if (viewTarget && starts) {
        completeTransition(record)
      } else {
        if (!viewTarget && starts) {
          if (horizontal && deltaX !== 0) {
            event.preventDefault()
          }
          return
        }
        const outcome = feedSpaceSwipe(swipeRef.current, input)
        swipeRef.current = outcome.state
        if (outcome.prevent || (horizontal && deltaX !== 0)) {
          event.preventDefault()
        }
        return
      }
    }
    if (settlingRef.current) {
      if (wheelSample) {
        event.preventDefault()
        return
      }
      const outcome = feedSpaceSwipe(swipeRef.current, input)
      swipeRef.current = outcome.state
      if (outcome.prevent) {
        event.preventDefault()
      }
      if (outcome.state.phase === 'following') {
        if (settleFinishRef.current) {
          settleFinishRef.current()
        }
        applyFollowing(outcome.state, outcome.offset)
      }
      return
    }
    if (wheelSample && now < wheelReadyAtRef.current) {
      event.preventDefault()
      return
    }
    const previous = swipeRef.current
    const outcome = feedSpaceSwipe(previous, input)
    swipeRef.current = outcome.state
    if (outcome.prevent) {
      event.preventDefault()
    }
    if (blocked) {
      if (previous.phase === 'following') {
        clearReleaseTimer()
        if (settleFinishRef.current) {
          settleFinishRef.current()
        }
        settleToRest(offsetRef.current, false)
      }
      return
    }
    if (outcome.state.phase === 'following') {
      applyFollowing(outcome.state, outcome.offset)
      return
    }
    if (previous.phase === 'following' && outcome.state.phase === 'discarding' && outcome.trigger === null && !outcome.state.step) {
      clearReleaseTimer()
      settleToRest(offsetRef.current, true)
    }
    clearReleaseTimer()
    if (outcome.trigger) {
      if (outcome.state.wheel) {
        wheelReadyAtRef.current = now + SWIPE_WHEEL_COOLDOWN_MS
        offsetRef.current = 0
      } else if (!outcome.state.step) {
        offsetRef.current = outcome.offset
        applyOffset(outcome.offset)
      }
      const animated = !outcome.state.step || outcome.state.wheel
      startTransition(outcome.trigger, offsetRef.current, animated)
    }
  }

  const upToDateHandlers = { wheel: onWheel, release }
  useLayoutEffect(() => {
    handlersRef.current = upToDateHandlers
  })

  useLayoutEffect(() => {
    viewRef.current = view
  }, [view])

  useLayoutEffect(() => {
    if (swipeRef.current.phase !== 'following' || transitionRef.current || settlingRef.current) {
      return
    }
    applyOffset(offsetRef.current)
  }, [panes])

  const enter = useMemo(() => {
    const active = view.activeSpaceId
    const previous = previousActiveRef.current
    if (previous === active) {
      return null
    }
    if (transitionRef.current) {
      return null
    }
    const fromIndex = view.spaces.findIndex((item) => item.id === previous)
    const toIndex = view.spaces.findIndex((item) => item.id === active)
    if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) {
      return null
    }
    return { fromIndex, toIndex }
  }, [view.activeSpaceId])

  useLayoutEffect(() => {
    const active = view.activeSpaceId
    const record = transitionRef.current
    if (record) {
      if (active === record.to) {
        maybeFinalize()
      } else if (active !== previousActiveRef.current && active !== record.from) {
        abortTransition(active)
      }
      previousActiveRef.current = active
      return
    }
    if (previousActiveRef.current !== active) {
      previousActiveRef.current = active
      setPanes([active])
    }
  }, [view.activeSpaceId])

  useEffect(() => {
    const element = pagerRef.current
    if (!element) {
      return undefined
    }
    const sidebar = element.closest('[data-region="sidebar"]')
    if (!(sidebar instanceof HTMLElement)) {
      return undefined
    }
    const listener = (event: WheelEvent): void => {
      handlersRef.current.wheel(event)
    }
    sidebar.addEventListener('wheel', listener, { passive: false })
    return () => {
      sidebar.removeEventListener('wheel', listener)
      clearReleaseTimer()
      clearTransitionTimer()
      const record = transitionRef.current
      if (record) {
        for (const animation of record.animations) {
          animation.cancel()
        }
        transitionRef.current = null
      }
    }
  }, [])

  return (
    <div className="space-pager" ref={pagerRef} data-space-swipe-moving={transitioning ? '' : undefined}>
      {panes.map((paneId) => {
        const active = paneId === view.activeSpaceId
        let paneEnter: { fromIndex: number; toIndex: number } | null = null
        if (active) {
          paneEnter = enter
        }
        return (
          <div
            key={paneId}
            className="space-pane"
            ref={(node) => {
              if (node) {
                paneRefs.current.set(paneId, node)
              } else {
                paneRefs.current.delete(paneId)
              }
            }}
            inert={!active}
          >
            <SpaceScroll spaceId={paneId} scrollMemory={scrollMemory.current}>
              <SpaceTree
                view={view}
                spaceId={paneId}
                activeTabId={spaceActiveTabId(view, paneId)}
                interactive={active}
                enter={paneEnter}
              />
            </SpaceScroll>
          </div>
        )
      })}
    </div>
  )
}
