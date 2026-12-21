import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

const FOLDER_TOGGLE_DURATION = 200
const FOLDER_TOGGLE_EASING = 'cubic-bezier(0, 0, 0.58, 1)'
const FALLBACK_ROW_HEIGHT = 28

interface Props {
  open: boolean
  collapsed: ReactNode
  children: ReactNode
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function cancelActiveAnimation(animationRef: { current: Animation | null }): void {
  const animation = animationRef.current
  if (!animation) {
    return
  }
  animationRef.current = null
  animation.onfinish = null
  animation.cancel()
}

function clearClipStyles(wrapper: HTMLDivElement): void {
  wrapper.classList.remove('folder-body-animating')
  wrapper.style.height = ''
}

function readRowHeight(element: HTMLElement): number {
  const raw = getComputedStyle(element).getPropertyValue('--row-height')
  const parsed = Number.parseFloat(raw)
  if (Number.isFinite(parsed)) {
    return parsed
  }
  return FALLBACK_ROW_HEIGHT
}

export function FolderBody({ open, collapsed, children }: Props) {
  const [expanded, setExpanded] = useState(open)
  const expandedRef = useRef(open)
  const previousOpenRef = useRef(open)
  const pendingFromRef = useRef<number | null>(null)
  const lastCollapsedHeightRef = useRef(0)
  const animationRef = useRef<Animation | null>(null)
  const wrapperRef = useRef<HTMLDivElement | null>(null)
  const innerRef = useRef<HTMLDivElement | null>(null)

  let hasCollapsed = false
  if (collapsed !== null && collapsed !== undefined && collapsed !== false) {
    hasCollapsed = true
  }

  const startOpenAnimation = useCallback((fromOverride: number | null) => {
    const wrapper = wrapperRef.current
    const inner = innerRef.current
    if (!wrapper || !inner) {
      return
    }
    let from = fromOverride
    if (from === null) {
      from = wrapper.getBoundingClientRect().height
    }
    cancelActiveAnimation(animationRef)
    const target = inner.getBoundingClientRect().height
    if (prefersReducedMotion() || Math.abs(target - from) < 0.5) {
      clearClipStyles(wrapper)
      return
    }
    wrapper.classList.add('folder-body-animating')
    wrapper.style.height = `${from}px`
    wrapper.getBoundingClientRect()
    wrapper.style.height = `${target}px`
    const animation = wrapper.animate(
      [{ height: `${from}px` }, { height: `${target}px` }],
      { duration: FOLDER_TOGGLE_DURATION, easing: FOLDER_TOGGLE_EASING }
    )
    animationRef.current = animation
    animation.onfinish = () => {
      if (animationRef.current !== animation) {
        return
      }
      animationRef.current = null
      clearClipStyles(wrapper)
    }
  }, [])

  const startCloseAnimation = useCallback(() => {
    const wrapper = wrapperRef.current
    if (!wrapper) {
      return
    }
    const from = wrapper.getBoundingClientRect().height
    cancelActiveAnimation(animationRef)
    if (prefersReducedMotion()) {
      clearClipStyles(wrapper)
      setExpanded(false)
      return
    }
    let target = 0
    if (hasCollapsed) {
      target = readRowHeight(wrapper)
    }
    if (Math.abs(from - target) < 0.5) {
      clearClipStyles(wrapper)
      setExpanded(false)
      return
    }
    wrapper.classList.add('folder-body-animating')
    wrapper.style.height = `${from}px`
    wrapper.getBoundingClientRect()
    wrapper.style.height = `${target}px`
    const animation = wrapper.animate(
      [{ height: `${from}px` }, { height: `${target}px` }],
      { duration: FOLDER_TOGGLE_DURATION, easing: FOLDER_TOGGLE_EASING }
    )
    animationRef.current = animation
    animation.onfinish = () => {
      if (animationRef.current !== animation) {
        return
      }
      animationRef.current = null
      setExpanded(false)
    }
  }, [hasCollapsed])

  useLayoutEffect(() => {
    const wrapper = wrapperRef.current
    if (!wrapper) {
      return
    }
    const wasOpen = previousOpenRef.current
    previousOpenRef.current = open
    if (wasOpen === open) {
      return
    }
    if (open) {
      if (expandedRef.current) {
        startOpenAnimation(null)
        return
      }
      pendingFromRef.current = lastCollapsedHeightRef.current
      setExpanded(true)
      return
    }
    if (expandedRef.current) {
      startCloseAnimation()
    }
  }, [open, startOpenAnimation, startCloseAnimation])

  useLayoutEffect(() => {
    expandedRef.current = expanded
    const wrapper = wrapperRef.current
    if (!wrapper) {
      return
    }
    if (!expanded) {
      clearClipStyles(wrapper)
      return
    }
    const from = pendingFromRef.current
    if (from === null) {
      return
    }
    pendingFromRef.current = null
    startOpenAnimation(from)
  }, [expanded, startOpenAnimation])

  useLayoutEffect(() => {
    const wrapper = wrapperRef.current
    if (!wrapper || open || expanded || animationRef.current) {
      return
    }
    lastCollapsedHeightRef.current = wrapper.getBoundingClientRect().height
  }, [open, expanded, collapsed])

  useEffect(() => {
    return () => {
      cancelActiveAnimation(animationRef)
    }
  }, [])

  let content = collapsed
  if (expanded) {
    content = children
  }

  return (
    <div className="folder-body" ref={wrapperRef}>
      <div className="folder-body-inner" ref={innerRef}>
        {content}
      </div>
    </div>
  )
}
