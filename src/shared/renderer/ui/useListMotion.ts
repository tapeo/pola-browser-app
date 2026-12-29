import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { DISCLOSURE_EASING } from './disclosure'
import { motionDurationMs, motionEasing, motionLengthPx, prefersReducedMotion } from './motion'

export interface ListMotionOptions {
  selector?: string
  axis?: 'x' | 'y'
  signature: string
  resetKey?: string
  enabled?: boolean
}

interface Offset {
  x: number
  y: number
}

interface Rect {
  left: number
  top: number
  width: number
  height: number
}

interface Snapshot {
  offset: Offset
  rect: Rect
  element: HTMLElement
}

const GHOST_STRIPPED_ATTRIBUTES = [
  'data-testid',
  'data-flip-id',
  'data-line-id',
  'data-line-kind',
  'data-strip-tab',
  'draggable',
  'title'
]

function measureRect(element: HTMLElement): Rect {
  const rect = element.getBoundingClientRect()
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
}

function playRemovedTabGhost(element: HTMLElement, rect: Rect, duration: number, axis: 'x' | 'y'): void {
  if (typeof document === 'undefined' || rect.width <= 0 || rect.height <= 0) {
    return
  }
  const layer = document.createElement('div')
  layer.className = 'tab-exit-layer'
  layer.dataset.region = 'sidebar'
  layer.setAttribute('aria-hidden', 'true')
  layer.style.cssText = 'position: fixed; left: 0; top: 0; width: 0; height: 0; min-width: 0; min-height: 0; padding: 0; margin: 0; z-index: 35; pointer-events: none; background: transparent; box-shadow: none; border: 0;'
  const ghost = element.cloneNode(true) as HTMLElement
  ghost.classList.add('tab-exit-ghost', 'tab-row-animating')
  for (const attribute of GHOST_STRIPPED_ATTRIBUTES) {
    ghost.removeAttribute(attribute)
  }
  for (const node of ghost.querySelectorAll<HTMLElement>('[tabindex]')) {
    node.tabIndex = -1
  }
  ghost.style.position = 'absolute'
  ghost.style.left = `${rect.left}px`
  ghost.style.top = `${rect.top}px`
  ghost.style.width = `${rect.width}px`
  ghost.style.height = `${rect.height}px`
  ghost.style.margin = '0'
  ghost.style.pointerEvents = 'none'
  layer.appendChild(ghost)
  document.body.appendChild(layer)
  let removed = false
  const cleanup = (): void => {
    if (removed) {
      return
    }
    removed = true
    layer.remove()
  }
  let animation: Animation
  if (axis === 'x') {
    animation = ghost.animate(
      [{ clipPath: 'inset(0 0 0 0)', opacity: 1 }, { clipPath: 'inset(0 100% 0 0)', opacity: 0.85 }],
      { duration, easing: DISCLOSURE_EASING, fill: 'forwards' }
    )
  } else {
    animation = ghost.animate(
      [{ height: `${rect.height}px` }, { height: '0px' }],
      { duration, easing: DISCLOSURE_EASING, fill: 'forwards' }
    )
  }
  animation.onfinish = cleanup
  animation.oncancel = cleanup
  window.setTimeout(cleanup, duration + 80)
}

export function documentOffset(element: HTMLElement): Offset {
  let x = 0
  let y = 0
  let node: HTMLElement | null = element
  while (node) {
    x += node.offsetLeft
    y += node.offsetTop
    node = node.offsetParent as HTMLElement | null
  }
  return { x, y }
}

export function visualTranslation(element: HTMLElement): Offset {
  const style = getComputedStyle(element)
  const transform = style.transform
  if (!transform || transform === 'none') {
    return { x: 0, y: 0 }
  }
  try {
    const matrix = new DOMMatrixReadOnly(transform)
    return { x: matrix.m41, y: matrix.m42 }
  } catch {
    return { x: 0, y: 0 }
  }
}

/**
 * Layout shift animation for keyed lists. Elements mark themselves with
 * data-flip-id; when their layout order changes the remaining items slide from
 * their previous position, newly mounted items fade and slide in from above,
 * and removed tab rows leave a short-lived upward ghost clone. Reduced motion
 * and reset keys (space change, folder disclosure) snap without animating.
 */
export function useListMotion(ref: RefObject<HTMLElement | null>, options: ListMotionOptions): void {
  const selector = options.selector ?? '[data-flip-id]'
  const axis = options.axis ?? 'y'
  const signature = options.signature
  const resetKey = options.resetKey ?? ''
  const enabled = options.enabled !== false
  const positionsRef = useRef<Map<string, Snapshot>>(new Map())
  const animationsRef = useRef<Map<HTMLElement, Animation>>(new Map())
  const resetRef = useRef<string | null>(null)
  const mountedRef = useRef(false)
  const optionsRef = useRef({ selector, axis, resetKey, enabled })
  optionsRef.current = { selector, axis, resetKey, enabled }

  useLayoutEffect(() => {
    const container = ref.current
    if (!container) {
      return
    }
    const { selector: query, axis: moveAxis, resetKey: reset, enabled: active } = optionsRef.current
    const elements = Array.from(container.querySelectorAll<HTMLElement>(query))
    const next = new Map<string, Snapshot>()
    const previous = positionsRef.current
    const canAnimate = active && mountedRef.current && resetRef.current === reset && !prefersReducedMotion()
    let duration = 0
    let easing = ''
    let enterDistance = 0
    let tokensRead = false

    const ensureTokens = (): boolean => {
      if (tokensRead) {
        return duration > 0
      }
      tokensRead = true
      duration = motionDurationMs('--duration-fast', container, 0)
      easing = motionEasing('--ease-swift', container, 'ease')
      enterDistance = motionLengthPx('--space-3', container, 0)
      return duration > 0
    }

    for (const element of elements) {
      const id = element.dataset.flipId
      if (!id) {
        continue
      }
      const offset = documentOffset(element)
      next.set(id, { offset, rect: measureRect(element), element })
    }

    const hasTabEnter =
      canAnimate &&
      moveAxis === 'y' &&
      elements.some((element) => {
        const id = element.dataset.flipId
        return Boolean(id && !previous.has(id) && element.dataset.part === 'tab-row')
      })
    let disclosureShift = false

    if (canAnimate) {
      ensureTokens()
    }
    if (canAnimate && duration > 0) {
      for (const [id, snapshot] of previous) {
        if (next.has(id)) {
          continue
        }
        if (snapshot.element.dataset.part !== 'tab-row') {
          continue
        }
        const prior = animationsRef.current.get(snapshot.element)
        if (prior && prior.playState === 'running') {
          continue
        }
        playRemovedTabGhost(snapshot.element, snapshot.rect, duration, moveAxis)
        disclosureShift = true
      }
    }

    if (!canAnimate) {
      for (const animation of animationsRef.current.values()) {
        animation.cancel()
      }
      animationsRef.current.clear()
    } else {
      const present = new Set(elements)
      for (const [element, animation] of animationsRef.current) {
        if (!present.has(element)) {
          animation.cancel()
          animationsRef.current.delete(element)
        }
      }
    }

    if (canAnimate) {
      for (const element of elements) {
        const id = element.dataset.flipId
        if (!id) {
          continue
        }
        const snapshot = next.get(id)
        if (!snapshot) {
          continue
        }
        const previousSnapshot = previous.get(id)
        if (!previousSnapshot) {
          if (element.dataset.part === 'tab-row' && moveAxis === 'y') {
            const targetHeight = snapshot.rect.height
            if (targetHeight <= 0 || !ensureTokens()) {
              continue
            }
            element.classList.add('tab-row-animating')
            element.style.height = '0px'
            element.getBoundingClientRect()
            element.style.height = `${targetHeight}px`
            const animation = element.animate(
              [{ height: '0px' }, { height: `${targetHeight}px` }],
              { duration, easing: DISCLOSURE_EASING }
            )
            animationsRef.current.set(element, animation)
            animation.onfinish = () => {
              if (animationsRef.current.get(element) !== animation) {
                return
              }
              animationsRef.current.delete(element)
              element.classList.remove('tab-row-animating')
              element.style.height = ''
              if (element.isConnected) {
                const current = positionsRef.current.get(id)
                if (current && current.element === element) {
                  current.rect = measureRect(element)
                }
              }
            }
            continue
          }
          if (!ensureTokens()) {
            continue
          }
          const enterTransform =
            moveAxis === 'x'
              ? `translateX(${enterDistance}px)`
              : `translateY(${-enterDistance}px)`
          const enterRest = moveAxis === 'x' ? 'translateX(0px)' : 'translateY(0px)'
          const animation = element.animate(
            [
              { opacity: 0, transform: enterTransform },
              { opacity: 1, transform: enterRest }
            ],
            { duration, easing }
          )
          animationsRef.current.set(element, animation)
          animation.onfinish = () => {
            if (animationsRef.current.get(element) === animation) {
              animationsRef.current.delete(element)
            }
            if (element.isConnected) {
              const current = positionsRef.current.get(id)
              if (current && current.element === element) {
                current.rect = measureRect(element)
              }
            }
          }
          continue
        }
        if (hasTabEnter) {
          continue
        }
        const delta =
          moveAxis === 'x' ? previousSnapshot.offset.x - snapshot.offset.x : previousSnapshot.offset.y - snapshot.offset.y
        if (Math.abs(delta) < 0.5) {
          continue
        }
        if (!ensureTokens()) {
          continue
        }
        const shiftDuration = duration
        const shiftEasing = disclosureShift ? DISCLOSURE_EASING : easing
        if (shiftDuration <= 0) {
          continue
        }
        const prior = animationsRef.current.get(element)
        const residual = visualTranslation(element)
        if (prior) {
          prior.cancel()
          animationsRef.current.delete(element)
        }
        const residualAxis = moveAxis === 'x' ? residual.x : residual.y
        const start = delta + residualAxis
        if (Math.abs(start) < 0.5) {
          continue
        }
        const from = moveAxis === 'x' ? `translateX(${start}px)` : `translateY(${start}px)`
        const to = moveAxis === 'x' ? 'translateX(0px)' : 'translateY(0px)'
        const animation = element.animate([{ transform: from }, { transform: to }], {
          duration: shiftDuration,
          easing: shiftEasing
        })
        animationsRef.current.set(element, animation)
        animation.onfinish = () => {
          if (animationsRef.current.get(element) === animation) {
            animationsRef.current.delete(element)
          }
          if (element.isConnected) {
            const current = positionsRef.current.get(id)
            if (current && current.element === element) {
              current.rect = measureRect(element)
            }
          }
        }
      }
    }

    positionsRef.current = next
    resetRef.current = reset
    mountedRef.current = true
  }, [signature, resetKey, ref])

  useEffect(() => {
    const animations = animationsRef.current
    return () => {
      for (const animation of animations.values()) {
        animation.cancel()
      }
      animations.clear()
    }
  }, [])

  useEffect(() => {
    const container = ref.current
    if (!container) {
      return undefined
    }
    let frame = 0
    let timer: number | null = null
    const refresh = (): void => {
      frame = 0
      const node = ref.current
      if (!node) {
        return
      }
      const { selector: query } = optionsRef.current
      const elements = Array.from(node.querySelectorAll<HTMLElement>(query))
      const next = new Map<string, Snapshot>()
      for (const element of elements) {
        const id = element.dataset.flipId
        if (!id) {
          continue
        }
        next.set(id, { offset: documentOffset(element), rect: measureRect(element), element })
      }
      if (next.size > 0 || positionsRef.current.size === 0) {
        positionsRef.current = next
      }
    }
    const scheduleFrame = (): void => {
      if (frame) {
        return
      }
      frame = requestAnimationFrame(refresh)
    }
    const scheduleSoon = (): void => {
      if (timer !== null) {
        window.clearTimeout(timer)
      }
      timer = window.setTimeout(() => {
        timer = null
        scheduleFrame()
      }, 80)
    }
    const observer = new ResizeObserver(scheduleFrame)
    observer.observe(container)
    window.addEventListener('scroll', scheduleSoon, true)
    window.addEventListener('resize', scheduleSoon)
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', scheduleSoon, true)
      window.removeEventListener('resize', scheduleSoon)
      if (frame) {
        cancelAnimationFrame(frame)
      }
      if (timer !== null) {
        window.clearTimeout(timer)
      }
    }
  }, [ref, signature])
}
