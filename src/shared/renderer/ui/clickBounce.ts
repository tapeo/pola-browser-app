import { bounceScaleForPressScale, parseMotionNumber, prefersReducedMotion } from './motion'

const BOUNCE_DURATION = 200
const DEFAULT_PRESS_SCALE = 0.94
const activeBounces = new WeakMap<Element, Animation>()

function pressScaleFor(element: Element): number {
  const raw = getComputedStyle(element).getPropertyValue('--press-scale').trim()
  const parsed = parseMotionNumber(raw)
  if (parsed === null) {
    return DEFAULT_PRESS_SCALE
  }
  return parsed
}

export function playClickBounce(element: Element | null): void {
  if (!element || typeof window === 'undefined') {
    return
  }
  if (typeof element.animate !== 'function' || typeof window.matchMedia !== 'function') {
    return
  }
  if (prefersReducedMotion()) {
    return
  }
  const scale = bounceScaleForPressScale(pressScaleFor(element))
  if (scale >= 1) {
    return
  }
  const previous = activeBounces.get(element)
  if (previous) {
    activeBounces.delete(element)
    previous.cancel()
  }
  const mid = `scale(${scale})`
  const animation = element.animate(
    [
      { transform: 'scale(1)', offset: 0 },
      { transform: mid, offset: 0.45 },
      { transform: mid, offset: 0.55 },
      { transform: 'scale(1)', offset: 1 }
    ],
    { duration: BOUNCE_DURATION, easing: 'ease-in-out' }
  )
  activeBounces.set(element, animation)
  animation.onfinish = () => {
    if (activeBounces.get(element) === animation) {
      activeBounces.delete(element)
    }
  }
}
