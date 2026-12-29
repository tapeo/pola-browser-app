import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { motionDurationMs, prefersReducedMotion } from '@/shared/renderer/ui/motion'
import { documentOffset, visualTranslation } from '@/shared/renderer/ui/useListMotion'
import { getDraggingTab } from './drag'
import { selectionMotion, type SelectionAxis, type SelectionBox } from './selectionMotion'

const SLIDE_MAX_MS = 220
const SLIDE_EASING = 'cubic-bezier(0.25, 0.1, 0.25, 1)'
const FADE_MS = 140

interface Selection {
  activeId: string | null
  structure: string
}

export interface SelectionSlideOptions {
  axis?: SelectionAxis
  findRow?: (container: HTMLElement, tabId: string) => HTMLElement | null
  ghostClassName?: string
  ghostPart?: string | null
}

interface Slide {
  ghosts: HTMLElement[]
  moving: HTMLElement | null
  target: HTMLElement
  animations: Animation[]
}

function defaultFindRow(container: HTMLElement, tabId: string): HTMLElement | null {
  return container.querySelector<HTMLElement>(`[data-testid="tab-row"][data-line-id="${CSS.escape(tabId)}"]`)
}

function rowBox(container: HTMLElement, row: HTMLElement): SelectionBox {
  const origin = documentOffset(container)
  const offset = documentOffset(row)
  return { top: offset.y - origin.y, left: offset.x - origin.x, width: row.offsetWidth, height: row.offsetHeight }
}

function visibleBox(ghost: HTMLElement): SelectionBox {
  const shift = visualTranslation(ghost)
  return { top: ghost.offsetTop + shift.y, left: ghost.offsetLeft + shift.x, width: ghost.offsetWidth, height: ghost.offsetHeight }
}

function createGhost(box: SelectionBox, options: SelectionSlideOptions): HTMLElement {
  const ghost = document.createElement('div')
  ghost.className = options.ghostClassName ?? 'tab-row active tab-selection-ghost'
  if (options.ghostPart !== null) {
    ghost.dataset.part = options.ghostPart ?? 'tab-row'
  }
  ghost.dataset.active = 'true'
  ghost.setAttribute('aria-hidden', 'true')
  Object.assign(ghost.style, { top: `${box.top}px`, left: `${box.left}px`, width: `${box.width}px`, height: `${box.height}px` })
  return ghost
}

function restyleWithoutTransition(row: HTMLElement): void {
  row.setAttribute('data-selection-settling', '')
  row.removeAttribute('data-selection-arriving')
  void row.offsetWidth
  row.removeAttribute('data-selection-settling')
}

function endSlide(slide: Slide): void {
  for (const animation of slide.animations) {
    animation.cancel()
  }
  for (const ghost of slide.ghosts) {
    ghost.remove()
  }
  restyleWithoutTransition(slide.target)
}

function slideSelection(
  container: HTMLElement,
  target: HTMLElement,
  from: SelectionBox,
  to: SelectionBox,
  duration: number,
  axis: SelectionAxis,
  options: SelectionSlideOptions
): Slide {
  const ghost = createGhost(to, options)
  container.prepend(ghost)
  let keyframes: Keyframe[]
  if (axis === 'horizontal') {
    keyframes = [{ transform: `translateX(${from.left - to.left}px)` }, { transform: 'translateX(0px)' }]
  } else {
    keyframes = [{ transform: `translateY(${from.top - to.top}px)` }, { transform: 'translateY(0px)' }]
  }
  const animation = ghost.animate(keyframes, { duration, easing: SLIDE_EASING })
  return { ghosts: [ghost], moving: ghost, target, animations: [animation] }
}

function fadeSelection(
  container: HTMLElement,
  target: HTMLElement,
  from: SelectionBox,
  to: SelectionBox,
  options: SelectionSlideOptions
): Slide {
  const leaving = createGhost(from, options)
  const entering = createGhost(to, options)
  container.prepend(leaving, entering)
  const timing: KeyframeAnimationOptions = { duration: FADE_MS, easing: 'ease', fill: 'forwards' }
  const animations = [leaving.animate([{ opacity: 1 }, { opacity: 0 }], timing), entering.animate([{ opacity: 0 }, { opacity: 1 }], timing)]
  return { ghosts: [leaving, entering], moving: null, target, animations }
}

export function useSelectionSlide(
  ref: RefObject<HTMLElement | null>,
  activeId: string | null,
  structure: string,
  options: SelectionSlideOptions = {}
): void {
  const axis = options.axis ?? 'vertical'
  const findRow = options.findRow ?? defaultFindRow
  const previousRef = useRef<Selection | null>(null)
  const slideRef = useRef<Slide | null>(null)

  useLayoutEffect(() => {
    const previous = previousRef.current
    previousRef.current = { activeId, structure }
    const container = ref.current
    let sourceId: string | null = null
    let target: HTMLElement | null = null
    if (container && activeId && previous && previous.structure === structure && previous.activeId !== activeId) {
      sourceId = previous.activeId
    }
    if (container && sourceId && activeId) {
      target = findRow(container, activeId)
      target?.setAttribute('data-selection-arriving', '')
    }

    const running = slideRef.current
    slideRef.current = null
    let interrupted: SelectionBox | null = null
    if (running) {
      if (running.moving) {
        interrupted = visibleBox(running.moving)
      }
      endSlide(running)
    }
    if (!container || !sourceId || !target) {
      return
    }
    const source = findRow(container, sourceId)
    if (!source || source.offsetHeight === 0 || target.offsetHeight === 0 || getDraggingTab() || prefersReducedMotion()) {
      restyleWithoutTransition(target)
      return
    }
    restyleWithoutTransition(source)
    const duration = Math.min(motionDurationMs('--duration-medium', container, 0), SLIDE_MAX_MS)
    if (duration <= 0) {
      restyleWithoutTransition(target)
      return
    }
    const from = interrupted ?? rowBox(container, source)
    const to = rowBox(container, target)
    const parentStyle = getComputedStyle(target.parentElement ?? container)
    let gapValue = parentStyle.rowGap
    if (axis === 'horizontal') {
      gapValue = parentStyle.columnGap
    }
    const gap = Number.parseFloat(gapValue) || 0
    let slide: Slide
    if (selectionMotion(from, to, gap, axis) === 'slide') {
      slide = slideSelection(container, target, from, to, duration, axis, options)
    } else {
      slide = fadeSelection(container, target, rowBox(container, source), to, options)
    }
    slideRef.current = slide
    slide.animations[0].onfinish = () => {
      if (slideRef.current !== slide) {
        return
      }
      slideRef.current = null
      endSlide(slide)
    }
  }, [ref, activeId, structure])

  useEffect(() => {
    return () => {
      if (slideRef.current) {
        endSlide(slideRef.current)
        slideRef.current = null
      }
    }
  }, [])
}
