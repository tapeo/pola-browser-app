import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import { TOP_TABS_STRIP_HEIGHT } from '@/shared/common/constants'
import { siteLabel } from '@/shared/common/url'
import type { Folder, ViewState } from '@/shared/common/types'
import { invoke, usePolaView } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { IconButton } from '@/shared/renderer/ui/components'
import { Icon } from '@/shared/renderer/ui/Icon'
import { useThemeStyles } from '@/shared/renderer/useThemeStyles'
import { childFolders } from '@/features/spaces/shared/folderTree'
import { rootItems } from '@/features/spaces/shared/rootOrder'
import { TabAudioBadge, TabCountBadge, TabIcon, tabAction, tabBadge } from '@/features/spaces/renderer'

const PANEL_WIDTH = 300
const PANEL_MARGIN = 8

interface FolderRow {
  kind: 'folder'
  folder: Folder
  depth: number
}

interface PanelTabRow {
  kind: 'tab'
  tab: ViewState['tabs'][string]
  depth: number
}

type RowNode = FolderRow | PanelTabRow

function panelTabTitle(tab: PanelTabRow['tab']): string {
  const title = tab.record.title.trim()
  if (title) {
    return title
  }
  const site = siteLabel(tab.record.url)
  if (site) {
    return site
  }
  return t('New tab')
}

function folderTabs(view: ViewState, folderId: string): PanelTabRow['tab'][] {
  return Object.entries(view.placements)
    .filter(([tabId, placement]) => placement.kind === 'pinned' && placement.folderId === folderId && Boolean(view.tabs[tabId]))
    .sort((left, right) => left[1].order - right[1].order)
    .map(([tabId]) => view.tabs[tabId])
}

function folderCount(view: ViewState, folder: Folder): number {
  let total = folderTabs(view, folder.id).length
  for (const child of childFolders(view.folders, folder.spaceId, folder.id)) {
    total += folderCount(view, child)
  }
  return total
}

function initialExpanded(view: ViewState): Set<string> {
  const result = new Set<string>()
  const placement = view.activeTabId ? view.placements[view.activeTabId] : undefined
  let current = placement ? placement.folderId ?? null : null
  const seen = new Set<string>()
  while (current) {
    if (seen.has(current)) {
      break
    }
    seen.add(current)
    const folder = view.folders.find((item) => item.id === current)
    if (!folder) {
      break
    }
    result.add(folder.id)
    current = folder.parentId ?? null
  }
  return result
}

function TabPanelContent({ view, spaceId }: { view: ViewState; spaceId: string }): ReactNode {
  const [expanded, setExpanded] = useState<Set<string>>(() => initialExpanded(view))
  const [activeIndex, setActiveIndex] = useState(0)
  const cardRef = useRef<HTMLDivElement | null>(null)
  const rowRefs = useRef<(HTMLDivElement | null)[]>([])

  useEffect(() => {
    const card = cardRef.current
    if (card) {
      card.focus()
    }
  }, [])

  useEffect(() => {
    if (activeIndex >= rowRefs.current.length) {
      setActiveIndex(0)
    }
  }, [activeIndex])

  useEffect(() => {
    const row = rowRefs.current[activeIndex]
    if (row) {
      row.scrollIntoView({ block: 'nearest' })
    }
  }, [activeIndex, expanded])

  const rows = useMemo(() => {
    const result: RowNode[] = []
    const addFolderContent = (folderId: string, depth: number): void => {
      for (const tab of folderTabs(view, folderId)) {
        result.push({ kind: 'tab', tab, depth })
      }
      for (const child of childFolders(view.folders, spaceId, folderId)) {
        result.push({ kind: 'folder', folder: child, depth })
        if (expanded.has(child.id)) {
          addFolderContent(child.id, depth + 1)
        }
      }
    }
    const essentials = Object.entries(view.placements)
      .filter(([tabId, placement]) => placement.kind === 'essential' && Boolean(view.tabs[tabId]))
      .sort((left, right) => left[1].order - right[1].order)
    for (const [tabId] of essentials) {
      result.push({ kind: 'tab', tab: view.tabs[tabId], depth: 0 })
    }
    for (const item of rootItems(view.folders, view.placements, spaceId)) {
      if (item.type === 'tab') {
        const tab = view.tabs[item.id]
        if (tab) {
          result.push({ kind: 'tab', tab, depth: 0 })
        }
        continue
      }
      const folder = view.folders.find((candidate) => candidate.id === item.id)
      if (!folder) {
        continue
      }
      result.push({ kind: 'folder', folder, depth: 0 })
      if (expanded.has(folder.id)) {
        addFolderContent(folder.id, 1)
      }
    }
    const regular = Object.entries(view.placements)
      .filter(([tabId, placement]) => placement.kind === 'regular' && placement.spaceId === spaceId && Boolean(view.tabs[tabId]))
      .sort((left, right) => left[1].order - right[1].order)
    for (const [tabId] of regular) {
      result.push({ kind: 'tab', tab: view.tabs[tabId], depth: 0 })
    }
    return result
  }, [view, spaceId, expanded])

  const close = (): void => {
    void invoke('spaces.closeTabPanel')
  }
  const openTab = (tabId: string): void => {
    void invoke('tabs.activate', { tabId }).then(() => invoke('spaces.closeTabPanel'))
  }
  const toggleFolder = (folderId: string): void => {
    setExpanded((current) => {
      const next = new Set(current)
      if (next.has(folderId)) {
        next.delete(folderId)
      } else {
        next.add(folderId)
      }
      return next
    })
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault()
      close()
      return
    }
    if (rows.length === 0) {
      return
    }
    let nextIndex = activeIndex
    if (event.key === 'ArrowDown') {
      nextIndex = Math.min(rows.length - 1, activeIndex + 1)
    } else if (event.key === 'ArrowUp') {
      nextIndex = Math.max(0, activeIndex - 1)
    } else if (event.key === 'Home') {
      nextIndex = 0
    } else if (event.key === 'End') {
      nextIndex = rows.length - 1
    } else if (event.key === 'Enter') {
      const row = rows[activeIndex]
      if (row) {
        event.preventDefault()
        if (row.kind === 'tab') {
          openTab(row.tab.record.id)
        } else {
          toggleFolder(row.folder.id)
        }
      }
      return
    } else if (event.key === 'ArrowRight') {
      const row = rows[activeIndex]
      if (row && row.kind === 'folder' && !expanded.has(row.folder.id)) {
        event.preventDefault()
        toggleFolder(row.folder.id)
      }
      return
    } else if (event.key === 'ArrowLeft') {
      const row = rows[activeIndex]
      if (row && row.kind === 'folder' && expanded.has(row.folder.id)) {
        event.preventDefault()
        toggleFolder(row.folder.id)
      }
      return
    } else {
      return
    }
    event.preventDefault()
    setActiveIndex(nextIndex)
  }

  const panel = view.tabSpanel
  const anchor = panel?.anchor ?? { x: PANEL_MARGIN, y: TOP_TABS_STRIP_HEIGHT, width: 0, height: 0 }
  const viewportWidth = window.innerWidth
  const viewportHeight = window.innerHeight
  let left = anchor.x
  const maxLeft = viewportWidth - PANEL_WIDTH - PANEL_MARGIN
  if (left > maxLeft) {
    left = maxLeft
  }
  if (left < PANEL_MARGIN) {
    left = PANEL_MARGIN
  }
  let top = anchor.y + anchor.height + 4 - TOP_TABS_STRIP_HEIGHT
  if (top < PANEL_MARGIN) {
    top = PANEL_MARGIN
  }
  let available = viewportHeight - top - PANEL_MARGIN
  if (available < 120) {
    available = 120
  }
  const cardStyle = {
    left: `${left}px`,
    top: `${top}px`,
    width: `${PANEL_WIDTH}px`,
    maxHeight: `${available}px`
  }

  rowRefs.current = []
  return (
    <div
      className="tabspanel-overlay"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) {
          close()
        }
      }}
    >
      <div ref={cardRef} className="tabspanel-card" style={cardStyle} tabIndex={-1} onKeyDown={onKeyDown}>
        {rows.map((row, index) => {
          const rowStyle = { paddingLeft: `calc(${row.depth} * var(--space-6) + var(--space-3))` }
          if (row.kind === 'folder') {
            const folder = row.folder
            const open = expanded.has(folder.id)
            let rowClass = 'tabspanel-row'
            if (index === activeIndex) {
              rowClass += ' active'
            }
            return (
              <div
                key={`folder:${folder.id}`}
                ref={(node) => {
                  rowRefs.current[index] = node
                }}
                className={rowClass}
                style={rowStyle}
                role="menuitem"
                aria-expanded={open}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => {
                  toggleFolder(folder.id)
                }}
                onContextMenu={(event) => {
                  event.preventDefault()
                  void invoke('spaces.contextMenu', { kind: 'folder', id: folder.id })
                }}
              >
                <span className="tabspanel-row-chevron" aria-hidden="true">
                  <Icon name={open ? 'chevronDown' : 'chevronRight'} size={12} />
                </span>
                <span className="tabspanel-row-icon tabspanel-folder-icon" aria-hidden="true">
                  <Icon name="folder" size={14} />
                </span>
                <span className="tabspanel-row-title">{folder.name}</span>
                <span className="tabspanel-row-count">{folderCount(view, folder)}</span>
              </div>
            )
          }
          const tab = row.tab
          const id = tab.record.id
          const runtime = tab.runtime
          const activeTab = view.activeTabId === id
          const placement = view.placements[id]
          const inPanel = view.panelTabId === id
          const inOtherWindow = tab.inOtherWindow
          const badge = tabBadge(view, tab)
          const action = tabAction(placement?.kind, runtime.loaded)
          const title = panelTabTitle(tab)
          let tooltip = title
          if (inPanel) {
            tooltip = t('Shown in side panel')
          } else if (inOtherWindow) {
            tooltip = t('Open in another window')
          }
          let rowClass = 'tabspanel-row'
          if (index === activeIndex) {
            rowClass += ' active'
          }
          if (!runtime.loaded) {
            rowClass += ' unloaded'
          }
          if (inPanel || inOtherWindow) {
            rowClass += ' dimmed'
          }
          if (activeTab) {
            rowClass += ' current'
          }
          return (
            <div
              key={`tab:${id}`}
              ref={(node) => {
                rowRefs.current[index] = node
              }}
              className={rowClass}
              style={rowStyle}
              data-testid="tabspanel-row"
              data-tab-id={id}
              data-active={activeTab ? 'true' : 'false'}
              role="menuitem"
              title={tooltip}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => {
                openTab(id)
              }}
              onAuxClick={(event) => {
                if (event.button === 1) {
                  event.preventDefault()
                  void invoke('tabs.closeOrUnload', { tabId: id })
                }
              }}
              onContextMenu={(event) => {
                event.preventDefault()
                void invoke('spaces.contextMenu', { kind: 'tab', id })
              }}
            >
              <span className="tabspanel-row-icon">
                <TabIcon tab={tab} badged={Boolean(badge)} />
                <TabCountBadge badge={badge} variant="row" />
              </span>
              <span className="tabspanel-row-title">{title}</span>
              <TabAudioBadge view={view} tab={tab} variant="row" />
              <span
                className="tabspanel-row-action"
                onClick={(event) => {
                  event.stopPropagation()
                }}
              >
                {action ? (
                  <IconButton
                    small
                    icon={action.icon}
                    label={action.label}
                    title={action.label}
                    onClick={() => void invoke(action.command, { tabId: id })}
                  />
                ) : null}
              </span>
            </div>
          )
        })}
        {rows.length === 0 ? <div className="tabspanel-empty">{t('No tabs in this space')}</div> : null}
      </div>
    </div>
  )
}

export function TabPanelPage(): ReactNode {
  const view = usePolaView()
  useThemeStyles(view)
  if (!view || !view.tabSpanel || !view.tabSpanel.open) {
    return null
  }
  return <TabPanelContent key={view.tabSpanel.spaceId} view={view} spaceId={view.tabSpanel.spaceId} />
}
