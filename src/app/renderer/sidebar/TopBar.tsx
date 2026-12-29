import { useState } from 'react'
import type { DragEvent, ReactNode } from 'react'
import type { TabView, ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { shortcutForCommand, withShortcutTitle } from '@/shared/renderer/platform'
import { IconButton } from '@/shared/renderer/ui/components'
import { NavButtons, UrlBar } from '@/features/navigation/renderer'
import { DownloadsButton } from '@/features/downloads/renderer'
import { rootItems } from '@/features/spaces/shared/rootOrder'
import { EssentialsGrid, FolderChip, SpaceSwitcher, TabIcon, TabStrip, nextSiblingId, sortedTabs } from '@/features/spaces/renderer'
import { getDraggingTab, prepareTabDrag, setDraggingTab } from '@/features/spaces/renderer'

interface PinnedIconProps {
  view: ViewState
  tab: TabView
  nextId: string | null
  dropTarget: PinnedDropTarget | null
  setDropTarget: (target: PinnedDropTarget | null) => void
  dropTo: (tabId: string, position: 'before' | 'after', nextId: string | null) => void
}

interface PinnedDropTarget {
  tabId: string
  position: 'before' | 'after'
}

function pinnedDropPosition(event: DragEvent, _tabId: string): 'before' | 'after' {
  const rect = event.currentTarget.getBoundingClientRect()
  if (event.clientX < rect.left + rect.width / 2) {
    return 'before'
  }
  return 'after'
}

function PinnedIcon({ view, tab, nextId, dropTarget, setDropTarget, dropTo }: PinnedIconProps): ReactNode {
  const id = tab.record.id
  const active = view.activeTabId === id
  let className = 'strip-pin'
  if (active) {
    className += ' active'
  }
  if (!tab.runtime.loaded) {
    className += ' unloaded'
  }
  if (dropTarget && dropTarget.tabId === id) {
    if (dropTarget.position === 'before') {
      className += ' drop-before'
    } else {
      className += ' drop-after'
    }
  }
  return (
    <button
      type="button"
      className={className}
      data-testid="strip-pin"
      data-pin-tab={id}
      title={tab.record.title || tab.record.url}
      aria-label={tab.record.title || tab.record.url}
      draggable
      onPointerDown={prepareTabDrag}
      onClick={() => void invoke('tabs.activate', { tabId: id })}
      onAuxClick={(event) => {
        if (event.button === 1) {
          void invoke('tabs.closeOrUnload', { tabId: id })
        }
      }}
      onContextMenu={(event) => {
        event.preventDefault()
        void invoke('spaces.contextMenu', { kind: 'tab', id })
      }}
      onDragStart={(event: DragEvent) => {
        setDraggingTab(id)
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('text/plain', id)
      }}
      onDragEnd={() => {
        setDraggingTab(null)
        setDropTarget(null)
      }}
      onDragOver={(event: DragEvent) => {
        if (!getDraggingTab()) {
          return
        }
        event.preventDefault()
        event.stopPropagation()
        setDropTarget({ tabId: id, position: pinnedDropPosition(event, id) })
      }}
      onDrop={(event: DragEvent) => {
        if (!getDraggingTab()) {
          return
        }
        event.preventDefault()
        event.stopPropagation()
        dropTo(id, pinnedDropPosition(event, id), nextId)
        setDropTarget(null)
      }}
    >
      <TabIcon tab={tab} />
    </button>
  )
}

export function TopBar({ view }: { view: ViewState }): ReactNode {
  const [pinnedDrop, setPinnedDrop] = useState<PinnedDropTarget | null>(null)
  const space = view.spaces.find((item) => item.id === view.activeSpaceId)
  if (!space) {
    return null
  }
  const spaceId = space.id
  const items = rootItems(view.folders, view.placements, spaceId)
  const pinnedTabs = sortedTabs(view, (tabId) => {
    const placement = view.placements[tabId]
    return placement.kind === 'pinned' && placement.spaceId === spaceId && !placement.folderId
  })
  const folders = items
    .filter((item) => item.type === 'folder')
    .map((item) => view.folders.find((folder) => folder.id === item.id))
    .filter((folder) => folder !== undefined)
  const pinnedIds = new Set(pinnedTabs.map((tab) => tab.record.id))
  const folderIds = new Set(folders.map((folder) => folder.id))
  const pinnedItems = items.filter((item) => {
    if (item.type === 'tab') {
      return pinnedIds.has(item.id)
    }
    return folderIds.has(item.id)
  })
  const newTabShortcut = shortcutForCommand(view, 'tabs.new')
  const newTabTitle = withShortcutTitle(t('New tab'), newTabShortcut)
  const panelShortcut = shortcutForCommand(view, 'sidePanel.toggle')
  const dropPinnedTo = (targetId: string, position: 'before' | 'after', nextId: string | null) => {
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
      kind: 'pinned',
      spaceId,
      folderId: null,
      beforeTabId
    })
  }
  return (
    <header className="topbar" data-region="sidebar" data-testid="topbar">
      <div className="topbar-strip">
        <SpaceSwitcher space={space} />
        <EssentialsGrid view={view} />
        <span className="strip-pinned" data-testid="strip-pinned">
          {pinnedItems.map((item) => {
            if (item.type === 'folder') {
              const folder = view.folders.find((candidate) => candidate.id === item.id)
              if (!folder) {
                return null
              }
              return <FolderChip key={folder.id} view={view} folder={folder} />
            }
            const tab = view.tabs[item.id]
            if (!tab) {
              return null
            }
            const next = nextSiblingId(tab.record.id, pinnedTabs)
            return (
              <PinnedIcon
                key={tab.record.id}
                view={view}
                tab={tab}
                nextId={next}
                dropTarget={pinnedDrop}
                setDropTarget={setPinnedDrop}
                dropTo={dropPinnedTo}
              />
            )
          })}
        </span>
        <TabStrip view={view} spaceId={spaceId} />
        <IconButton icon="plus" label={t('New tab')} title={newTabTitle} className="strip-plus" onClick={() => void invoke('tabs.new')} />
        <span className="strip-drag-space" />
      </div>
      <div className="topbar-toolbar" data-part="nav-row">
        <NavButtons view={view} />
        <UrlBar view={view} />
        <IconButton
          icon="extensions"
          label={t('Extensions')}
          title={t('Extensions')}
          onClick={() => void invoke('shell.openSettings', { section: 'extensions' })}
        />
        <DownloadsButton view={view} />
        <IconButton
          icon="panelRight"
          label={t('Side panel')}
          title={withShortcutTitle(t('Side panel'), panelShortcut)}
          active={view.panel.open}
          className="topbar-panel-toggle"
          onClick={() => void invoke('sidePanel.toggle')}
        />
        <IconButton
          icon="settings"
          label={t('Settings')}
          title={withShortcutTitle(t('Settings'), shortcutForCommand(view, 'shell.openSettings'))}
          onClick={() => void invoke('shell.openSettings')}
        />
      </div>
    </header>
  )
}
