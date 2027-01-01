import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

interface Props {
  spaceId: string
  scrollMemory: Map<string, number>
  children: ReactNode
}

export function SpaceScroll({ spaceId, scrollMemory, children }: Props) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [visible, setVisible] = useState(false)
  const [overflowTop, setOverflowTop] = useState(false)
  const [overflowBottom, setOverflowBottom] = useState(false)
  const pointerRef = useRef(false)
  const timerRef = useRef<number | null>(null)

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) {
      return undefined
    }
    const saved = scrollMemory.get(spaceId)
    if (saved !== undefined && saved > 0) {
      element.scrollTop = saved
    }
    return () => {
      scrollMemory.set(spaceId, element.scrollTop)
    }
  }, [spaceId, scrollMemory])

  useEffect(() => {
    const element = ref.current
    if (!element) {
      return
    }
    const update = () => {
      const max = element.scrollHeight - element.clientHeight
      setOverflowTop(element.scrollTop > 1)
      setOverflowBottom(element.scrollTop < max - 1)
    }
    const observer = new ResizeObserver(update)
    observer.observe(element)
    let content = element.firstElementChild
    if (content) {
      observer.observe(content)
    }
    const mutations = new MutationObserver(() => {
      const next = element.firstElementChild
      if (next === content) {
        return
      }
      if (content) {
        observer.unobserve(content)
      }
      content = next
      if (content) {
        observer.observe(content)
      }
      update()
    })
    mutations.observe(element, { childList: true })
    const onScroll = () => {
      scrollMemory.set(spaceId, element.scrollTop)
      update()
      setVisible(true)
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
      }
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null
        if (!pointerRef.current) {
          setVisible(false)
        }
      }, 700)
    }
    element.addEventListener('scroll', onScroll, { passive: true })
    update()
    return () => {
      element.removeEventListener('scroll', onScroll)
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
      observer.disconnect()
      mutations.disconnect()
    }
  }, [spaceId, scrollMemory])

  return (
    <div
      ref={ref}
      className={visible ? 'sidebar-scroll sidebar-scroll-visible' : 'sidebar-scroll'}
      data-space-id={spaceId}
      data-overflow-top={overflowTop ? '' : undefined}
      data-overflow-bottom={overflowBottom ? '' : undefined}
      onPointerEnter={() => {
        pointerRef.current = true
        setVisible(true)
      }}
      onPointerLeave={() => {
        pointerRef.current = false
        if (timerRef.current === null) {
          setVisible(false)
        }
      }}
    >
      {children}
    </div>
  )
}
