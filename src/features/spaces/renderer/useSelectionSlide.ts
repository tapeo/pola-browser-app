import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { motionDurationMs, prefersReducedMotion } from '@/shared/renderer/ui/motion'
import { documentOffset, visualTranslation } from '@/shared/renderer/ui/useListMotion'
import { getDraggingTab } from './drag'
import { selectionMotion, type SelectionBox } from './selectionMotion'

const SLIDE_MAX_MS = 220
const SLIDE_EASING = 'cubic-bezier(0.25, 0.1, 0.25, 1)'
const FADE_MS = 140

interface Selection {
  activeId: string | null
  structure: string
}

interface Slide {
  ghosts: HTMLElement[]
  moving: HTMLElement | null
  target: HTMLElement
  animations: Animation[]
}

function queryRow(container: HTMLElement, tabId: string): HTMLElement | null {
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

function createGhost(box: SelectionBox): HTMLElement {
  const ghost = document.createElement('div')
  ghost.className = 'tab-row active tab-selection-ghost'
  ghost.dataset.part = 'tab-row'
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

function slideSelection(container: HTMLElement, target: HTMLElement, from: SelectionBox, to: SelectionBox, duration: number): Slide {
  const ghost = createGhost(to)
  container.prepend(ghost)
  const animation = ghost.animate(
    [{ transform: `translateY(${from.top - to.top}px)` }, { transform: 'translateY(0px)' }],
    { duration, easing: SLIDE_EASING }
  )
  return { ghosts: [ghost], moving: ghost, target, animations: [animation] }
}

function fadeSelection(container: HTMLElement, target: HTMLElement, from: SelectionBox, to: SelectionBox): Slide {
  const leaving = createGhost(from)
  const entering = createGhost(to)
  container.prepend(leaving, entering)
  const timing: KeyframeAnimationOptions = { duration: FADE_MS, easing: 'ease', fill: 'forwards' }
  const animations = [leaving.animate([{ opacity: 1 }, { opacity: 0 }], timing), entering.animate([{ opacity: 0 }, { opacity: 1 }], timing)]
  return { ghosts: [leaving, entering], moving: null, target, animations }
}

export function useSelectionSlide(ref: RefObject<HTMLElement | null>, activeId: string | null, structure: string): void {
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
      target = queryRow(container, activeId)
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
    const source = queryRow(container, sourceId)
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
    const gap = Number.parseFloat(getComputedStyle(target.parentElement ?? container).rowGap) || 0
    let slide: Slide
    if (selectionMotion(from, to, gap) === 'slide') {
      slide = slideSelection(container, target, from, to, duration)
    } else {
      slide = fadeSelection(container, target, rowBox(container, source), to)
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
