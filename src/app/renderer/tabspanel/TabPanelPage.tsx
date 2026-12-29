import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import { TOP_TABS_STRIP_HEIGHT } from '@/shared/common/constants'
import { siteLabel } from '@/shared/common/url'
import type { Folder, TabSpanelView, TabView, ViewState } from '@/shared/common/types'
import { invoke, usePolaView, useUiEvents } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { IconButton } from '@/shared/renderer/ui/components'
import { Icon, type IconName } from '@/shared/renderer/ui/Icon'
import { useThemeStyles } from '@/shared/renderer/useThemeStyles'
import { childFolders } from '@/features/spaces/shared/folderTree'
import { rootItems } from '@/features/spaces/shared/rootOrder'
import { TabAudioBadge, TabCountBadge, TabIcon, tabBadge } from '@/features/spaces/renderer'

const PANEL_WIDTH = 300
const PANEL_MARGIN = 8

interface FolderRow {
  kind: 'folder'
  folder: Folder
  depth: number
}

interface PanelTabRow {
  kind: 'tab'
  tab: TabView
  depth: number
}

interface NewFolderRow {
  kind: 'new-folder'
  parentId: string
  depth: number
}

type RowNode = FolderRow | PanelTabRow | NewFolderRow

interface NewFolderState {
  parentId: string
  tabId: string | null
  draft: string
}

interface RenameFolderState {
  id: string
  draft: string
}

function panelTabTitle(tab: TabView): string {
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

function folderTabs(view: ViewState, folderId: string): TabView[] {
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

function isInside(view: ViewState, folderId: string, ancestorId: string): boolean {
  let current = view.folders.find((folder) => folder.id === folderId)
  const seen = new Set<string>()
  while (current) {
    if (seen.has(current.id)) {
      return false
    }
    seen.add(current.id)
    if (current.id === ancestorId) {
      return true
    }
    const parentId = current.parentId ?? null
    if (parentId === null) {
      return false
    }
    current = view.folders.find((folder) => folder.id === parentId)
  }
  return false
}

function initialExpanded(view: ViewState, panel: TabSpanelView): Set<string> {
  const result = new Set<string>()
  const placement = view.activeTabId ? view.placements[view.activeTabId] : undefined
  let current = placement ? placement.folderId ?? null : null
  if (panel.mode === 'folder' && panel.folderId && current === panel.folderId) {
    current = null
  }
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
    const parentId = folder.parentId ?? null
    if (panel.mode === 'folder' && parentId === panel.folderId) {
      break
    }
    current = parentId
  }
  return result
}

function TabPanelContent({ view, panel }: { view: ViewState; panel: TabSpanelView }): ReactNode {
  const [expanded, setExpanded] = useState<Set<string>>(() => initialExpanded(view, panel))
  const [activeIndex, setActiveIndex] = useState(0)
  const [renameFolder, setRenameFolder] = useState<RenameFolderState | null>(null)
  const [newFolder, setNewFolder] = useState<NewFolderState | null>(null)
  const cardRef = useRef<HTMLDivElement | null>(null)
  const rowRefs = useRef<(HTMLDivElement | null)[]>([])
  const spaceId = panel.spaceId
  const rootFolderId = panel.mode === 'folder' ? panel.folderId : null
  const folderInScope = (folderId: string): boolean => {
    if (panel.mode === 'all') {
      return true
    }
    if (!rootFolderId) {
      return false
    }
    return folderId === rootFolderId || isInside(view, folderId, rootFolderId)
  }

  const addAncestors = (target: Set<string>, folderId: string, includeSelf: boolean): void => {
    let current: string | null = folderId
    if (!includeSelf) {
      const folder = view.folders.find((item) => item.id === folderId)
      if (!folder) {
        return
      }
      current = folder.parentId ?? null
    }
    const seen = new Set<string>()
    while (current) {
      if (seen.has(current)) {
        break
      }
      seen.add(current)
      const skipRoot = panel.mode === 'folder' && current === rootFolderId
      if (!skipRoot) {
        target.add(current)
      }
      const folder = view.folders.find((item) => item.id === current)
      if (!folder) {
        break
      }
      current = folder.parentId ?? null
    }
  }
  const expandAncestors = (folderId: string): void => {
    setExpanded((current) => {
      const next = new Set(current)
      addAncestors(next, folderId, false)
      return next
    })
  }
  const expandParent = (folderId: string): void => {
    setExpanded((current) => {
      const next = new Set(current)
      addAncestors(next, folderId, true)
      return next
    })
  }

  useUiEvents((event) => {
    if (event.type === 'folder-rename' && typeof event.folderId === 'string') {
      const folder = view.folders.find((item) => item.id === event.folderId)
      if (!folder || folder.parentId === null || !folderInScope(folder.id)) {
        return
      }
      expandAncestors(folder.id)
      setRenameFolder({ id: folder.id, draft: folder.name })
      return
    }
    if (event.type === 'folder-new' && typeof event.parentId === 'string') {
      if (!folderInScope(event.parentId)) {
        return
      }
      let tabId: string | null = null
      if (typeof event.tabId === 'string') {
        tabId = event.tabId
      }
      expandParent(event.parentId)
      setNewFolder({ parentId: event.parentId, tabId, draft: '' })
    }
  })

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
  }, [activeIndex, expanded, newFolder, renameFolder])

  const rows: RowNode[] = []
  const addFolderContent = (folderId: string, depth: number): void => {
    for (const tab of folderTabs(view, folderId)) {
      rows.push({ kind: 'tab', tab, depth })
    }
    for (const child of childFolders(view.folders, spaceId, folderId)) {
      rows.push({ kind: 'folder', folder: child, depth })
      if (expanded.has(child.id)) {
        addFolderContent(child.id, depth + 1)
      }
    }
    if (newFolder && newFolder.parentId === folderId) {
      rows.push({ kind: 'new-folder', parentId: folderId, depth })
    }
  }
  if (panel.mode === 'folder' && rootFolderId) {
    addFolderContent(rootFolderId, 0)
  } else {
    const essentials = Object.entries(view.placements)
      .filter(([tabId, placement]) => placement.kind === 'essential' && Boolean(view.tabs[tabId]))
      .sort((left, right) => left[1].order - right[1].order)
    for (const [tabId] of essentials) {
      rows.push({ kind: 'tab', tab: view.tabs[tabId], depth: 0 })
    }
    for (const item of rootItems(view.folders, view.placements, spaceId)) {
      if (item.type === 'tab') {
        const tab = view.tabs[item.id]
        if (tab) {
          rows.push({ kind: 'tab', tab, depth: 0 })
        }
        continue
      }
      const folder = view.folders.find((candidate) => candidate.id === item.id)
      if (!folder) {
        continue
      }
      rows.push({ kind: 'folder', folder, depth: 0 })
      if (expanded.has(folder.id)) {
        addFolderContent(folder.id, 1)
      }
    }
    const regular = Object.entries(view.placements)
      .filter(([tabId, placement]) => placement.kind === 'regular' && placement.spaceId === spaceId && Boolean(view.tabs[tabId]))
      .sort((left, right) => left[1].order - right[1].order)
    for (const [tabId] of regular) {
      rows.push({ kind: 'tab', tab: view.tabs[tabId], depth: 0 })
    }
  }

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
  const submitRename = (): void => {
    if (!renameFolder) {
      return
    }
    const name = renameFolder.draft.trim()
    const folderId = renameFolder.id
    setRenameFolder(null)
    if (name) {
      void invoke('spaces.renameFolder', { folderId, name })
    }
  }
  const submitNewFolder = (): void => {
    if (!newFolder) {
      return
    }
    const name = newFolder.draft.trim()
    if (!name) {
      setNewFolder(null)
      return
    }
    const target = newFolder
    setNewFolder(null)
    let targetSpaceId = spaceId
    if (panel.mode === 'folder' && rootFolderId) {
      const root = view.folders.find((folder) => folder.id === rootFolderId)
      if (root) {
        targetSpaceId = root.spaceId
      }
    }
    void invoke('spaces.createFolder', {
      spaceId: targetSpaceId,
      name,
      tabId: target.tabId,
      parentId: target.parentId
    })
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.target instanceof HTMLInputElement) {
      return
    }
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
        } else if (row.kind === 'folder') {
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

  const anchor = panel.anchor ?? { x: PANEL_MARGIN, y: TOP_TABS_STRIP_HEIGHT, width: 0, height: 0 }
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
          if (row.kind === 'new-folder') {
            return (
              <div key={`new:${row.parentId}`} className="tabspanel-row tabspanel-input-row" style={rowStyle}>
                <span className="tabspanel-row-icon">
                  <Icon name="folder" size={14} />
                </span>
                <input
                  className="tabspanel-input"
                  autoFocus
                  aria-label={t('Folder name')}
                  placeholder={t('Folder name')}
                  value={newFolder ? newFolder.draft : ''}
                  onChange={(event) => {
                    const value = event.target.value
                    setNewFolder((current) => {
                      if (!current) {
                        return current
                      }
                      return { ...current, draft: value }
                    })
                  }}
                  onBlur={() => setNewFolder(null)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      event.stopPropagation()
                      submitNewFolder()
                    } else if (event.key === 'Escape') {
                      event.preventDefault()
                      event.stopPropagation()
                      setNewFolder(null)
                    }
                  }}
                />
              </div>
            )
          }
          if (row.kind === 'folder') {
            const folder = row.folder
            if (renameFolder && renameFolder.id === folder.id) {
              return (
                <div key={`folder:${folder.id}`} className="tabspanel-row tabspanel-input-row" style={rowStyle}>
                  <span className="tabspanel-row-icon">
                    <Icon name="folder" size={14} />
                  </span>
                  <input
                    className="tabspanel-input"
                    autoFocus
                    aria-label={t('Folder name')}
                    placeholder={t('Folder name')}
                    value={renameFolder.draft}
                    onFocus={(event) => event.currentTarget.select()}
                    onChange={(event) => {
                      const value = event.target.value
                      setRenameFolder((current) => {
                        if (!current) {
                          return current
                        }
                        return { ...current, draft: value }
                      })
                    }}
                    onBlur={() => setRenameFolder(null)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        event.stopPropagation()
                        submitRename()
                      } else if (event.key === 'Escape') {
                        event.preventDefault()
                        event.stopPropagation()
                        setRenameFolder(null)
                      }
                    }}
                  />
                </div>
              )
            }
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
          const regular = placement?.kind === 'regular'
          const inPanel = view.panelTabId === id
          const inOtherWindow = tab.inOtherWindow
          const badge = tabBadge(view, tab)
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
          const showAction = regular || runtime.loaded
          let actionIcon: IconName = 'minus'
          let actionLabel = t('Unload tab')
          let actionCommand = 'tabs.unload'
          if (regular) {
            actionIcon = 'close'
            actionLabel = t('Close tab')
            actionCommand = 'tabs.close'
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
              {showAction ? (
                <span
                  className="tabspanel-row-action"
                  onClick={(event) => {
                    event.stopPropagation()
                  }}
                >
                  <IconButton
                    small
                    icon={actionIcon}
                    label={actionLabel}
                    title={actionLabel}
                    onClick={() => void invoke(actionCommand, { tabId: id })}
                  />
                </span>
              ) : null}
            </div>
          )
        })}
        {rows.length === 0 ? (
          <div className="tabspanel-empty">{panel.mode === 'folder' ? t('Empty folder') : t('No tabs in this space')}</div>
        ) : null}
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
  const panel = view.tabSpanel
  const key = `${panel.mode}:${panel.folderId ?? panel.spaceId}`
  return <TabPanelContent key={key} view={view} panel={panel} />
}
