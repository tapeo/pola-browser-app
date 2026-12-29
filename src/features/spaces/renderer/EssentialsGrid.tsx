import { useEffect, useRef, useState } from 'react'
import type { DragEvent } from 'react'
import type { TabView, ViewState } from '@/shared/common/types'
import { siteLabel } from '@/shared/common/url'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { TabIcon } from './TabIcon'
import { SiteRing } from './SiteRing'
import { TabAudioBadge, TabCountBadge, TabProfileEmoji, tabBadge, tabProfile } from './TabBadges'
import { useListMotion } from '@/shared/renderer/ui/useListMotion'
import { essentialsOverflow } from './essentialsLayout'
import { getDraggingTab, prepareTabDrag, setDraggingTab, subscribeDragging, useDraggingTab } from './drag'
import { prewarmPointerDown, prewarmPointerEnter, prewarmPointerLeave } from './tabPrewarm'

interface Props {
  view: ViewState
}

interface DropTarget {
  tabId: string
  position: 'before' | 'after'
}

function revealBehavior(): ScrollBehavior {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return 'auto'
  }
  return 'smooth'
}

export function EssentialsGrid({ view }: Props) {
  const draggingTab = useDraggingTab()
  const [over, setOver] = useState<DropTarget | null>(null)
  const [dragOverEmpty, setDragOverEmpty] = useState(false)
  const [overflowLeft, setOverflowLeft] = useState(false)
  const [overflowRight, setOverflowRight] = useState(false)
  const [focusId, setFocusId] = useState<string | null>(null)
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  const gridRef = useRef<HTMLDivElement | null>(null)
  const [tileRefs] = useState<Map<string, HTMLDivElement>>(() => new Map())

  const entries = Object.entries(view.placements)
    .filter(([, placement]) => placement.kind === 'essential')
    .sort((a, b) => a[1].order - b[1].order)
  const tabs: TabView[] = []
  for (const [tabId] of entries) {
    const tab = view.tabs[tabId]
    if (tab) {
      tabs.push(tab)
    }
  }
  const tabCount = tabs.length
  const [emptyDropzoneReady, setEmptyDropzoneReady] = useState(false)
  const show = tabCount > 0 || (draggingTab !== null && emptyDropzoneReady)
  const essentialsSignature = tabs
    .map((tab) => `${tab.record.id}:${view.placements[tab.record.id]?.order ?? ''}`)
    .join('|')
  useListMotion(gridRef, { axis: 'x', signature: essentialsSignature })

  useEffect(() => {
    return subscribeDragging((item) => {
      if (item) {
        return
      }
      setOver(null)
      setDragOverEmpty(false)
    })
  }, [])

  useEffect(() => {
    if (!container) {
      return undefined
    }
    const update = () => {
      const next = essentialsOverflow(container.scrollLeft, container.clientWidth, container.scrollWidth)
      setOverflowLeft(next.left)
      setOverflowRight(next.right)
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(container)
    container.addEventListener('scroll', update, { passive: true })
    return () => {
      observer.disconnect()
      container.removeEventListener('scroll', update)
    }
  }, [container, tabCount, show])

  useEffect(() => {
    if (!container) {
      return undefined
    }
    const onWheel = (event: WheelEvent) => {
      const max = container.scrollWidth - container.clientWidth
      if (max <= 1) {
        return
      }
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) {
        return
      }
      event.preventDefault()
      let next = container.scrollLeft + event.deltaY
      if (next < 0) {
        next = 0
      }
      if (next > max) {
        next = max
      }
      container.scrollLeft = next
    }
    container.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      container.removeEventListener('wheel', onWheel)
    }
  }, [container])

  useEffect(() => {
    const id = view.activeTabId
    if (!id) {
      return
    }
    const tile = tileRefs.get(id)
    if (!tile || !tile.isConnected) {
      return
    }
    tile.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: revealBehavior() })
  }, [view.activeTabId, tabCount, tileRefs])

  useEffect(() => {
    if (tabCount > 0 || draggingTab === null) {
      setEmptyDropzoneReady(false)
      return undefined
    }
    if (emptyDropzoneReady) {
      return undefined
    }
    const frame = requestAnimationFrame(() => {
      setEmptyDropzoneReady(true)
    })
    return () => {
      cancelAnimationFrame(frame)
    }
  }, [tabCount, draggingTab, emptyDropzoneReady])

  if (!show) {
    return null
  }

  const focusTile = (id: string) => {
    setFocusId(id)
    const tile = tileRefs.get(id)
    if (!tile) {
      return
    }
    tile.focus()
    tile.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: revealBehavior() })
  }

  const nextEssentialAfter = (targetId: string, draggedId: string): string | null => {
    const index = tabs.findIndex((tab) => tab.record.id === targetId)
    if (index < 0) {
      return null
    }
    for (let cursor = index + 1; cursor < tabs.length; cursor += 1) {
      const candidate = tabs[cursor]
      if (candidate.record.id === draggedId) {
        continue
      }
      return candidate.record.id
    }
    return null
  }

  const dropOn = (targetId: string | null, position: 'before' | 'after') => {
    const tabId = getDraggingTab()
    if (!tabId) {
      return
    }
    setDraggingTab(null)
    if (targetId && targetId === tabId) {
      return
    }
    let beforeTabId: string | null = null
    if (targetId && position === 'before') {
      beforeTabId = targetId
    } else if (targetId) {
      beforeTabId = nextEssentialAfter(targetId, tabId)
    }
    void invoke('tabs.moveTab', { tabId, kind: 'essential', spaceId: null, folderId: null, beforeTabId })
  }

  const dropPosition = (event: DragEvent, targetId: string): 'before' | 'after' => {
    const tile = tileRefs.get(targetId)
    if (!tile) {
      return 'after'
    }
    const rect = tile.getBoundingClientRect()
    if (event.clientX < rect.left + rect.width / 2) {
      return 'before'
    }
    return 'after'
  }

  const activeSpace = view.spaces.find((space) => space.id === view.activeSpaceId)
  let defaultProfileId = ''
  if (activeSpace) {
    defaultProfileId = activeSpace.defaultProfileId
  }

  let tabbableId: string | null = null
  if (focusId && tabs.some((tab) => tab.record.id === focusId)) {
    tabbableId = focusId
  } else if (view.activeTabId && tabs.some((tab) => tab.record.id === view.activeTabId)) {
    tabbableId = view.activeTabId
  } else if (tabs.length > 0) {
    tabbableId = tabs[0].record.id
  }

  const containerClass = tabCount === 0 ? 'essentials essentials-empty' : 'essentials'
  const overflowLeftAttr = tabCount > 0 && overflowLeft ? '' : undefined
  const overflowRightAttr = tabCount > 0 && overflowRight ? '' : undefined
  const dropzoneClass = dragOverEmpty ? 'essentials-dropzone drop-active' : 'essentials-dropzone'

  return (
    <div
      ref={(node) => {
        gridRef.current = node
        setContainer(node)
      }}
      className={containerClass}
      data-testid="essentials"
      data-part="essentials"
      data-overflow-left={overflowLeftAttr}
      data-overflow-right={overflowRightAttr}
      onDragOver={(event) => {
        if (!getDraggingTab()) {
          return
        }
        event.preventDefault()
        if (tabCount === 0) {
          setOver(null)
          setDragOverEmpty(true)
          return
        }
        const lastId = tabs[tabCount - 1].record.id
        setOver((current) => {
          if (current && current.tabId === lastId && current.position === 'after') {
            return current
          }
          return { tabId: lastId, position: 'after' }
        })
      }}
      onDragLeave={(event) => {
        const next = event.relatedTarget as Node | null
        if (next && event.currentTarget.contains(next)) {
          return
        }
        setOver(null)
        setDragOverEmpty(false)
      }}
      onDrop={(event) => {
        if (!getDraggingTab()) {
          return
        }
        event.preventDefault()
        event.stopPropagation()
        let targetId: string | null = null
        if (tabCount > 0) {
          targetId = tabs[tabCount - 1].record.id
        }
        dropOn(targetId, 'after')
        setOver(null)
        setDragOverEmpty(false)
      }}
    >
      {tabCount === 0 ? (
        <div className={dropzoneClass} data-testid="essentials-dropzone">
          Drop to add to essentials
        </div>
      ) : (
        tabs.map((tab, index) => {
          const id = tab.record.id
          const runtime = tab.runtime
          const active = view.activeTabId === id
          let className = 'essential-tile'
          if (active) {
            className += ' active'
          }
          if (!runtime.loaded) {
            className += ' unloaded'
          }
          if (runtime.crashed) {
            className += ' crashed'
          }
          if (view.panelTabId === id) {
            className += ' in-panel'
          }
          if (tab.inOtherWindow) {
            className += ' in-other-window'
          }
          if (draggingTab === id) {
            className += ' dragging'
          }
          if (over && over.tabId === id) {
            if (over.position === 'before') {
              className += ' drop-before'
            } else {
              className += ' drop-after'
            }
          }
          const site = siteLabel(tab.record.url)
          const pageTitle = tab.record.title.trim()
          let ariaLabel = pageTitle
          if (!ariaLabel) {
            ariaLabel = site
          }
          if (!ariaLabel) {
            ariaLabel = t('New tab')
          }
          let tooltip = ariaLabel
          if (pageTitle && site) {
            tooltip = `${pageTitle}\n${site}`
          }
          if (tab.inOtherWindow) {
            tooltip = t('Open in another window')
          }
          const previewInfo = view.linkPreview
          let previewTab: TabView | null = null
          if (previewInfo && previewInfo.parentTabId === id && previewInfo.previewTabId) {
            previewTab = view.tabs[previewInfo.previewTabId] ?? null
          }
          const profile = tabProfile(view, tab)
          const showProfile = tab.record.profileId !== defaultProfileId
          if (showProfile && profile) {
            ariaLabel += `, ${t('{name} profile', { name: profile.name })}`
          }
          let tabIndex = -1
          if (tabbableId === id) {
            tabIndex = 0
          }
          const showSiteRing = view.settings.essentialsSiteColors === true && active && !runtime.crashed
          return (
            <div
              key={id}
              ref={(element) => {
                if (element) {
                  tileRefs.set(id, element)
                } else {
                  tileRefs.delete(id)
                }
              }}
              className={className}
              data-testid="essential-tile"
              data-part="essential-tile"
              data-flip-id={`essential:${id}`}
              data-active={active ? 'true' : 'false'}
              data-unloaded={runtime.loaded ? 'false' : 'true'}
              data-tab-id={id}
              role="button"
              tabIndex={tabIndex}
              aria-label={ariaLabel}
              title={tooltip}
              draggable
              onPointerEnter={() => prewarmPointerEnter(tab)}
              onPointerLeave={() => prewarmPointerLeave(id)}
              onPointerDown={(event) => {
                prepareTabDrag()
                prewarmPointerDown(event, tab)
              }}
              onFocus={() => setFocusId(id)}
              onClick={() => void invoke('tabs.activate', { tabId: id })}
              onAuxClick={(event) => {
                if (event.button === 1) {
                  void invoke('tabs.unload', { tabId: id })
                }
              }}
              onContextMenu={(event) => {
                event.preventDefault()
                void invoke('spaces.contextMenu', { kind: 'tab', id })
              }}
              onKeyDown={(event) => {
                if (event.target !== event.currentTarget) {
                  return
                }
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  void invoke('tabs.activate', { tabId: id })
                  return
                }
                let nextIndex: number | null = null
                if (event.key === 'ArrowRight') {
                  nextIndex = index + 1
                } else if (event.key === 'ArrowLeft') {
                  nextIndex = index - 1
                } else if (event.key === 'Home') {
                  nextIndex = 0
                } else if (event.key === 'End') {
                  nextIndex = tabs.length - 1
                }
                if (nextIndex === null || nextIndex < 0 || nextIndex >= tabs.length) {
                  return
                }
                event.preventDefault()
                focusTile(tabs[nextIndex].record.id)
              }}
              onDragStart={(event: DragEvent) => {
                setDraggingTab(id)
                event.dataTransfer.effectAllowed = 'move'
                event.dataTransfer.setData('text/plain', id)
              }}
              onDragEnd={() => {
                setDraggingTab(null)
                setOver(null)
                setDragOverEmpty(false)
              }}
              onDragOver={(event: DragEvent) => {
                if (!getDraggingTab()) {
                  return
                }
                event.preventDefault()
                event.stopPropagation()
                const position = dropPosition(event, id)
                setOver((current) => {
                  if (current && current.tabId === id && current.position === position) {
                    return current
                  }
                  return { tabId: id, position }
                })
              }}
              onDrop={(event: DragEvent) => {
                if (!getDraggingTab()) {
                  return
                }
                event.preventDefault()
                event.stopPropagation()
                dropOn(id, dropPosition(event, id))
                setOver(null)
              }}
            >
              <span className="essential-avatar">
                <TabIcon tab={tab} badged={Boolean(tabBadge(view, tab))} />
              </span>
              {previewTab ? (
                <span
                  className="essential-preview-badge"
                  title={previewTab.record.title || siteLabel(previewTab.record.url)}
                >
                  <TabIcon tab={previewTab} />
                </span>
              ) : null}
              {showSiteRing ? <SiteRing favicon={tab.record.favicon} /> : null}
              <TabCountBadge badge={tabBadge(view, tab)} variant="tile" />
              <TabAudioBadge view={view} tab={tab} variant="tile" />
              <TabProfileEmoji profile={profile} show={showProfile} />
            </div>
          )
        })
      )}
    </div>
  )
}
