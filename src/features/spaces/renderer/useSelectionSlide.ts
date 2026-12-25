import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { motionDurationMs, motionEasing, prefersReducedMotion } from '@/shared/renderer/ui/motion'
import { documentOffset } from '@/shared/renderer/ui/useListMotion'
import { getDraggingTab } from './drag'

interface Selection {
  activeId: string | null
  structure: string
}

interface Slide {
  ghost: HTMLElement
  target: HTMLElement
  animation: Animation
}

interface Box {
  top: number
  left: number
  width: number
  height: number
}

function findRow(container: HTMLElement, tabId: string): HTMLElement | null {
  const row = container.querySelector<HTMLElement>(`[data-testid="tab-row"][data-line-id="${CSS.escape(tabId)}"]`)
  if (!row || row.offsetHeight === 0) {
    return null
  }
  return row
}

function rowBox(container: HTMLElement, row: HTMLElement): Box {
  const origin = documentOffset(container)
  const offset = documentOffset(row)
  return { top: offset.y - origin.y, left: offset.x - origin.x, width: row.offsetWidth, height: row.offsetHeight }
}

function ghostBox(ghost: HTMLElement): Box {
  return { top: ghost.offsetTop, left: ghost.offsetLeft, width: ghost.offsetWidth, height: ghost.offsetHeight }
}

function boxStyle(box: Box): Record<keyof Box, string> {
  return { top: `${box.top}px`, left: `${box.left}px`, width: `${box.width}px`, height: `${box.height}px` }
}

function createGhost(): HTMLElement {
  const ghost = document.createElement('div')
  ghost.className = 'tab-row active tab-selection-ghost'
  ghost.dataset.part = 'tab-row'
  ghost.dataset.active = 'true'
  ghost.setAttribute('aria-hidden', 'true')
  return ghost
}

function restyleWithoutTransition(row: HTMLElement): void {
  row.setAttribute('data-selection-settling', '')
  row.removeAttribute('data-selection-arriving')
  void row.offsetWidth
  row.removeAttribute('data-selection-settling')
}

function endSlide(slide: Slide): void {
  slide.animation.cancel()
  slide.ghost.remove()
  restyleWithoutTransition(slide.target)
}

export function useSelectionSlide(ref: RefObject<HTMLElement | null>, activeId: string | null, structure: string): void {
  const previousRef = useRef<Selection | null>(null)
  const slideRef = useRef<Slide | null>(null)

  useLayoutEffect(() => {
    const previous = previousRef.current
    previousRef.current = { activeId, structure }
    const running = slideRef.current
    slideRef.current = null
    let interrupted: Box | null = null
    if (running) {
      interrupted = ghostBox(running.ghost)
      endSlide(running)
    }
    const container = ref.current
    if (!container || !previous || previous.structure !== structure || previous.activeId === activeId) {
      return
    }
    if (!previous.activeId || !activeId || getDraggingTab() || prefersReducedMotion()) {
      return
    }
    const source = findRow(container, previous.activeId)
    const target = findRow(container, activeId)
    if (!source || !target) {
      return
    }
    restyleWithoutTransition(source)
    target.setAttribute('data-selection-arriving', '')
    const duration = motionDurationMs('--duration-fast', container, 0)
    if (duration <= 0) {
      restyleWithoutTransition(target)
      return
    }
    const from = interrupted ?? rowBox(container, source)
    const to = rowBox(container, target)
    const ghost = createGhost()
    Object.assign(ghost.style, boxStyle(to))
    container.prepend(ghost)
    const animation = ghost.animate([boxStyle(from), boxStyle(to)], {
      duration,
      easing: motionEasing('--ease-swift', container, 'ease')
    })
    const slide: Slide = { ghost, target, animation }
    slideRef.current = slide
    animation.onfinish = () => {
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
