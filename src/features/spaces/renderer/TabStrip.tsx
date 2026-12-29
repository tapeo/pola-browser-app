import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { DragEvent } from 'react'
import type { ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { StripTab, type StripDropTarget } from './StripTab'
import { getDraggingTab, setDraggingTab } from './drag'
import { nextSiblingId, sortedTabs } from './tabList'
import { useSelectionSlide, type SelectionSlideOptions } from './useSelectionSlide'
import { useListMotion } from '@/shared/renderer/ui/useListMotion'

interface Props {
  view: ViewState
  spaceId: string
  defaultProfileId: string
  children?: ReactNode
  onLineDragOver?: (event: DragEvent<HTMLDivElement>) => void
  onLineDragLeave?: (event: DragEvent<HTMLDivElement>) => void
  onLineDrop?: (event: DragEvent<HTMLDivElement>) => void
}

const STRIP_SELECTION_OPTIONS: SelectionSlideOptions = {
  axis: 'horizontal',
  findRow: (container, tabId) => container.querySelector<HTMLElement>(`[data-strip-tab="${CSS.escape(tabId)}"]`),
  ghostClassName: 'strip-tab active tab-selection-ghost'
}

function revealBehavior(): ScrollBehavior {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return 'auto'
  }
  return 'smooth'
}

function countHidden(element: HTMLElement): number {
  const left = element.scrollLeft
  const right = left + element.clientWidth
  let hidden = 0
  const nodes = element.querySelectorAll<HTMLElement>('[data-strip-tab]')
  for (const node of nodes) {
    if (node.hasAttribute('data-collapsed')) {
      continue
    }
    const start = node.offsetLeft
    const end = start + node.offsetWidth
    if (end > right + 1 || start < left - 1) {
      hidden += 1
    }
  }
  return hidden
}

export function TabStrip({ view, spaceId, defaultProfileId, children, onLineDragOver, onLineDragLeave, onLineDrop }: Props): ReactNode {
  const [dropTarget, setDropTarget] = useState<StripDropTarget | null>(null)
  const [hiddenCount, setHiddenCount] = useState(0)
  const [overflowLeft, setOverflowLeft] = useState(false)
  const [overflowRight, setOverflowRight] = useState(false)
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const innerRef = useRef<HTMLDivElement | null>(null)

  const regular = sortedTabs(view, (tabId) => {
    const placement = view.placements[tabId]
    return placement.kind === 'regular' && placement.spaceId === spaceId
  })
  const structureSignature = useMemo(() => {
    const parts: string[] = [spaceId]
    for (const folder of view.folders) {
      if (folder.spaceId !== spaceId) {
        continue
      }
      parts.push(`f:${folder.id}:${folder.parentId ?? ''}:${folder.order}:${folder.collapsed ? '1' : '0'}`)
    }
    for (const [tabId, placement] of Object.entries(view.placements)) {
      if (placement.kind === 'essential' || placement.spaceId !== spaceId || !view.tabs[tabId]) {
        continue
      }
      parts.push(`t:${tabId}:${placement.kind}:${placement.folderId ?? ''}:${placement.order}`)
    }
    parts.sort()
    return parts.join('|')
  }, [spaceId, view.folders, view.placements, view.tabs])
  const folderResetKey = useMemo(() => {
    const parts: string[] = [spaceId]
    for (const folder of view.folders) {
      if (folder.spaceId === spaceId) {
        parts.push(`${folder.id}:${folder.collapsed ? '1' : '0'}`)
      }
    }
    parts.sort()
    return parts.join('|')
  }, [spaceId, view.folders])
  const layoutSignature = `${structureSignature}|${view.activeTabId ?? ''}`
  useSelectionSlide(innerRef, view.activeTabId, structureSignature, STRIP_SELECTION_OPTIONS)
  useListMotion(innerRef, {
    axis: 'x',
    signature: layoutSignature,
    resetKey: folderResetKey,
    selector: '[data-flip-id]:not([data-collapsed])'
  })

  const updateOverflow = useCallback(() => {
    const element = viewportRef.current
    if (!element) {
      return
    }
    setHiddenCount(countHidden(element))
    setOverflowLeft(element.scrollLeft > 1)
    const right = element.scrollLeft + element.clientWidth
    setOverflowRight(element.scrollWidth > right + 1)
  }, [])

  useEffect(() => {
    const element = viewportRef.current
    if (!element) {
      return undefined
    }
    updateOverflow()
    let timer: number | null = null
    const schedule = (): void => {
      if (timer !== null) {
        window.clearTimeout(timer)
      }
      timer = window.setTimeout(() => {
        timer = null
        updateOverflow()
      }, 80)
    }
    const observer = new ResizeObserver(schedule)
    observer.observe(element)
    const content = element.firstElementChild
    if (content) {
      observer.observe(content)
    }
    return () => {
      if (timer !== null) {
        window.clearTimeout(timer)
      }
      observer.disconnect()
    }
  }, [updateOverflow, regular.length])

  useEffect(() => {
    const element = viewportRef.current
    if (!element) {
      return undefined
    }
    const onWheel = (event: WheelEvent) => {
      const max = element.scrollWidth - element.clientWidth
      if (max <= 1) {
        return
      }
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
        return
      }
      event.preventDefault()
      let next = element.scrollLeft + event.deltaY
      if (next < 0) {
        next = 0
      }
      if (next > max) {
        next = max
      }
      element.scrollLeft = next
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      element.removeEventListener('wheel', onWheel)
    }
  }, [])

  useLayoutEffect(() => {
    updateOverflow()
  }, [updateOverflow, view.placements, view.activeTabId])

  useEffect(() => {
    const element = viewportRef.current
    const id = view.activeTabId
    if (!element || !id) {
      return
    }
    const node = element.querySelector<HTMLElement>(`[data-strip-tab="${id}"]`)
    if (!node) {
      return
    }
    const start = node.offsetLeft
    const end = start + node.offsetWidth
    const left = element.scrollLeft
    const right = left + element.clientWidth
    if (start < left + 1) {
      element.scrollTo({ left: start - 1, behavior: revealBehavior() })
    } else if (end > right - 1) {
      element.scrollTo({ left: end - element.clientWidth + 1, behavior: revealBehavior() })
    }
  }, [view.activeTabId, regular.length])

  const dropTo = (targetId: string, position: 'before' | 'after', nextId: string | null) => {
    const tabId = getDraggingTab()
    setDraggingTab(null)
    if (!tabId || tabId === targetId) {
      return
    }
    let beforeTabId: string | null = nextId
    if (position === 'before') {
      beforeTabId = targetId
    }
    void invoke('tabs.moveTab', {
      tabId,
      kind: 'regular',
      spaceId,
      folderId: null,
      beforeTabId
    })
  }

  let viewportClass = 'strip-tabs'
  if (overflowLeft) {
    viewportClass += ' overflow-left'
  }
  if (overflowRight || hiddenCount > 0) {
    viewportClass += ' overflow-right'
  }

  return (
    <>
      <div
        ref={viewportRef}
        className={viewportClass}
        data-testid="strip-tabs"
        onScroll={updateOverflow}
        onDragOver={onLineDragOver}
        onDragLeave={onLineDragLeave}
        onDrop={onLineDrop}
      >
        <div className="strip-tabs-inner" ref={innerRef}>
          {children}
          {regular.map((tab) => (
            <StripTab
              key={tab.record.id}
              view={view}
              tab={tab}
              defaultProfileId={defaultProfileId}
              depth={0}
              inFolder={false}
              mark={null}
              collapsed={false}
              nextId={nextSiblingId(tab.record.id, regular)}
              dropTarget={dropTarget}
              setDropTarget={setDropTarget}
              dropTo={dropTo}
            />
          ))}
        </div>
      </div>
      {hiddenCount > 0 ? (
        <button
          type="button"
          className="strip-overflow"
          data-testid="strip-overflow"
          title={t('{count} tabs out of view', { count: hiddenCount })}
          aria-label={t('All tabs')}
          onClick={(event) => {
            const rect = event.currentTarget.getBoundingClientRect()
            void invoke('tabs.listMenu', {
              spaceId,
              anchor: { x: rect.left, y: rect.top, width: rect.width, height: rect.height }
            })
          }}
        >
          +{hiddenCount}
        </button>
      ) : null}
    </>
  )
}
