import { ipcRenderer } from 'electron'
import {
  SWIPE_CHANNEL,
  createSwipeTracker,
  normalizeWheelDelta,
  trackSwipeWheel,
  type SwipeTracker
} from '../shared/swipe'

function targetElement(target: EventTarget | null): Element | null {
  if (target instanceof Element) {
    return target
  }
  if (target instanceof Node) {
    return target.parentElement
  }
  return null
}

function canElementScrollHorizontally(element: Element, sign: number): boolean {
  const overflow = element.scrollWidth - element.clientWidth
  if (overflow <= 1) {
    return false
  }
  const style = getComputedStyle(element)
  const isRoot = element === document.scrollingElement
  const scrollable = style.overflowX === 'auto' || style.overflowX === 'scroll' || style.overflowX === 'overlay'
  if (!scrollable && !isRoot) {
    return false
  }
  if (isRoot && (style.overflowX === 'hidden' || style.overflowX === 'clip')) {
    return false
  }
  const maxScroll = element.scrollWidth - element.clientWidth
  if (style.direction === 'rtl') {
    if (sign > 0) {
      return element.scrollLeft < -1
    }
    return element.scrollLeft > -maxScroll + 1
  }
  if (sign > 0) {
    return element.scrollLeft < maxScroll - 1
  }
  return element.scrollLeft > 1
}

function scrollChain(event: WheelEvent): Element[] {
  const elements: Element[] = []
  for (const item of event.composedPath()) {
    if (item instanceof Element) {
      elements.push(item)
    }
  }
  if (elements.length > 0) {
    return elements
  }
  let node = targetElement(event.target)
  while (node) {
    elements.push(node)
    node = node.parentElement
  }
  return elements
}

function canScrollHorizontally(event: WheelEvent, sign: number): boolean {
  for (const element of scrollChain(event)) {
    if (canElementScrollHorizontally(element, sign)) {
      return true
    }
  }
  const root = document.scrollingElement
  if (root) {
    return canElementScrollHorizontally(root, sign)
  }
  return false
}

function isTopFrame(): boolean {
  try {
    return window.top === window
  } catch {
    return false
  }
}

let tracker: SwipeTracker = createSwipeTracker()

function handleWheel(event: WheelEvent): void {
  const deltaX = normalizeWheelDelta(event.deltaX, event.deltaMode, window.innerWidth)
  const deltaY = normalizeWheelDelta(event.deltaY, event.deltaMode, window.innerHeight)
  const blocked = event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented
  let canScroll = false
  const horizontal = Math.abs(deltaX) > Math.abs(deltaY) && deltaX !== 0
  if (horizontal && !blocked) {
    let sign = 1
    if (deltaX < 0) {
      sign = -1
    }
    canScroll = canScrollHorizontally(event, sign)
  }
  const step = trackSwipeWheel(tracker, { deltaX, deltaY, now: performance.now(), blocked, canScroll })
  tracker = step.tracker
  if (step.handled) {
    event.preventDefault()
  }
  if (step.trigger) {
    ipcRenderer.send(SWIPE_CHANNEL, step.trigger)
  }
}

if (isTopFrame()) {
  window.addEventListener('wheel', handleWheel, { passive: false })
}
