import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { motionDurationMs, motionEasing, prefersReducedMotion } from './motion'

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

function documentOffset(element: HTMLElement): Offset {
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

function visualTranslation(element: HTMLElement): Offset {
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
 * their previous position, and newly mounted items fade in. Reduced motion and
 * reset keys (space change, folder disclosure) snap without animating.
 */
export function useListMotion(ref: RefObject<HTMLElement | null>, options: ListMotionOptions): void {
  const selector = options.selector ?? '[data-flip-id]'
  const axis = options.axis ?? 'y'
  const signature = options.signature
  const resetKey = options.resetKey ?? ''
  const enabled = options.enabled !== false
  const positionsRef = useRef<Map<string, Offset>>(new Map())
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
    const next = new Map<string, Offset>()
    const canAnimate = active && mountedRef.current && resetRef.current === reset && !prefersReducedMotion()
    let duration = 0
    let easing = ''
    let tokensRead = false

    const ensureTokens = (): boolean => {
      if (tokensRead) {
        return duration > 0
      }
      tokensRead = true
      duration = motionDurationMs('--duration-fast', container, 0)
      easing = motionEasing('--ease-swift', container, 'ease')
      return duration > 0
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

    for (const element of elements) {
      const id = element.dataset.flipId
      if (!id) {
        continue
      }
      const offset = documentOffset(element)
      next.set(id, offset)
      if (!canAnimate) {
        continue
      }
      const previous = positionsRef.current.get(id)
      if (!previous) {
        if (!ensureTokens()) {
          continue
        }
        const animation = element.animate([{ opacity: 0 }, { opacity: 1 }], { duration, easing })
        animationsRef.current.set(element, animation)
        animation.onfinish = () => {
          if (animationsRef.current.get(element) === animation) {
            animationsRef.current.delete(element)
          }
        }
        continue
      }
      const delta = moveAxis === 'x' ? previous.x - offset.x : previous.y - offset.y
      if (Math.abs(delta) < 0.5) {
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
      if (Math.abs(start) < 0.5 || !ensureTokens()) {
        continue
      }
      const from = moveAxis === 'x' ? `translateX(${start}px)` : `translateY(${start}px)`
      const to = moveAxis === 'x' ? 'translateX(0px)' : 'translateY(0px)'
      const animation = element.animate([{ transform: from }, { transform: to }], { duration, easing })
      animationsRef.current.set(element, animation)
      animation.onfinish = () => {
        if (animationsRef.current.get(element) === animation) {
          animationsRef.current.delete(element)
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
}
