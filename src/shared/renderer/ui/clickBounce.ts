const BOUNCE_DURATION = 200
const activeBounces = new WeakMap<Element, Animation>()

export function playClickBounce(element: Element | null): void {
  if (!element || typeof window === 'undefined') {
    return
  }
  if (typeof element.animate !== 'function' || typeof window.matchMedia !== 'function') {
    return
  }
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return
  }
  const previous = activeBounces.get(element)
  if (previous) {
    activeBounces.delete(element)
    previous.cancel()
  }
  const animation = element.animate(
    [
      { transform: 'scale(1)', offset: 0 },
      { transform: 'scale(0.99)', offset: 0.45 },
      { transform: 'scale(0.99)', offset: 0.55 },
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
