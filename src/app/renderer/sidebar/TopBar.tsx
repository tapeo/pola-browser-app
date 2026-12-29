import { useEffect, useState } from 'react'
import type { DragEvent, ReactNode } from 'react'
import { isPrivateProfileId } from '@/shared/common/profiles'
import { siteLabel } from '@/shared/common/url'
import type { TabView, ViewState } from '@/shared/common/types'
import { invoke, useUiEvents } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { shortcutForCommand, withShortcutTitle } from '@/shared/renderer/platform'
import { IconButton } from '@/shared/renderer/ui/components'
import { Icon } from '@/shared/renderer/ui/Icon'
import { NavButtons, UrlBar } from '@/features/navigation/renderer'
import { DownloadsButton } from '@/features/downloads/renderer'
import { TopExtensionsMenu } from '@/features/extensions/renderer'
import { rootItems } from '@/features/spaces/shared/rootOrder'
import {
  EssentialsGrid,
  FolderChip,
  NewFolderChip,
  SpaceSwitcher,
  TabIcon,
  TabStrip,
  nextSiblingId,
  sortedTabs
} from '@/features/spaces/renderer'
import { getDraggingTab, prepareTabDrag, setDraggingTab } from '@/features/spaces/renderer'
import { TopNotices } from './TopNotices'

interface PinnedIconProps {
  view: ViewState
  tab: TabView
  defaultProfileId: string
  nextId: string | null
  dropTarget: PinnedDropTarget | null
  setDropTarget: (target: PinnedDropTarget | null) => void
  dropTo: (tabId: string, position: 'before' | 'after', nextId: string | null) => void
}

interface PinnedDropTarget {
  tabId: string
  position: 'before' | 'after'
}

interface RenameState {
  id: string
  draft: string
}

interface NewFolderState {
  spaceId: string
  tabId: string | null
  parentId: string | null
  draft: string
}

function pinnedDropPosition(event: DragEvent, _tabId: string): 'before' | 'after' {
  const rect = event.currentTarget.getBoundingClientRect()
  if (event.clientX < rect.left + rect.width / 2) {
    return 'before'
  }
  return 'after'
}

function pinnedTitle(tab: TabView): string {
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

function PinnedIcon({
  view,
  tab,
  defaultProfileId,
  nextId,
  dropTarget,
  setDropTarget,
  dropTo
}: PinnedIconProps): ReactNode {
  const id = tab.record.id
  const active = view.activeTabId === id
  const privateTab = isPrivateProfileId(tab.record.profileId)
  const profile = view.profiles.find((item) => item.id === tab.record.profileId)
  const showProfile = !privateTab && Boolean(profile) && tab.record.profileId !== defaultProfileId
  const inPanel = view.panelTabId === id
  const inOtherWindow = tab.inOtherWindow
  const badge = view.tabBadges?.[id]
  const audible = tab.runtime.audible
  const muted = Boolean(view.mutedTabs[id])
  let title = pinnedTitle(tab)
  if (inPanel) {
    title = t('Shown in side panel')
  } else if (inOtherWindow) {
    title = t('Open in another window')
  } else if (showProfile && profile) {
    title = `${pinnedTitle(tab)} · ${t('{name} profile', { name: profile.name })}`
  }
  let className = 'strip-pin'
  if (active) {
    className += ' active'
  }
  if (!tab.runtime.loaded) {
    className += ' unloaded'
  }
  if (inPanel) {
    className += ' in-panel'
  }
  if (inOtherWindow) {
    className += ' in-other-window'
  }
  if (dropTarget && dropTarget.tabId === id) {
    if (dropTarget.position === 'before') {
      className += ' drop-before'
    } else {
      className += ' drop-after'
    }
  }
  let audioLabel = t('Mute')
  if (muted) {
    audioLabel = t('Unmute')
  }
  return (
    <button
      type="button"
      className={className}
      data-testid="strip-pin"
      data-pin-tab={id}
      title={title}
      aria-label={title}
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
      {badge ? <span className="strip-pin-dot" aria-hidden="true" /> : null}
      {audible || muted ? (
        <span
          className="strip-pin-audio"
          role="button"
          tabIndex={-1}
          title={audioLabel}
          aria-label={audioLabel}
          onPointerDown={(event) => {
            event.stopPropagation()
          }}
          onClick={(event) => {
            event.stopPropagation()
            void invoke('media.muteToggle', { tabId: id })
          }}
        >
          <Icon name={muted ? 'muted' : 'audio'} size={10} />
        </span>
      ) : null}
      {showProfile && profile ? (
        <span
          className="strip-pin-profile"
          aria-hidden="true"
          style={{ background: `var(--profile-${profile.color})` }}
        />
      ) : null}
    </button>
  )
}

export function TopBar({ view }: { view: ViewState }): ReactNode {
  const [pinnedDrop, setPinnedDrop] = useState<PinnedDropTarget | null>(null)
  const [renamingSpace, setRenamingSpace] = useState<RenameState | null>(null)
  const [renamingFolder, setRenamingFolder] = useState<RenameState | null>(null)
  const [newFolder, setNewFolder] = useState<NewFolderState | null>(null)
  const space = view.spaces.find((item) => item.id === view.activeSpaceId)
  const spaceId = space ? space.id : ''

  useEffect(() => {
    setRenamingFolder(null)
    setNewFolder(null)
    setRenamingSpace((current) => {
      if (!current) {
        return current
      }
      if (current.id !== spaceId) {
        return null
      }
      return current
    })
  }, [spaceId])

  useUiEvents((event) => {
    if (event.type === 'space-rename' && typeof event.spaceId === 'string') {
      const target = view.spaces.find((item) => item.id === event.spaceId)
      let draft = ''
      if (target) {
        draft = target.name
      }
      setRenamingSpace({ id: event.spaceId, draft })
      return
    }
    if (event.type === 'folder-rename' && typeof event.folderId === 'string') {
      const folder = view.folders.find((item) => item.id === event.folderId)
      if (folder && folder.spaceId === view.activeSpaceId && folder.parentId === null) {
        setRenamingFolder({ id: event.folderId, draft: folder.name })
      }
      return
    }
    if (event.type === 'folder-new') {
      let tabId: string | null = null
      if (typeof event.tabId === 'string') {
        tabId = event.tabId
      }
      let parentId: string | null = null
      if (typeof event.parentId === 'string') {
        parentId = event.parentId
      }
      if (parentId !== null && view.tabSpanel?.open) {
        return
      }
      let targetSpaceId = view.activeSpaceId
      if (typeof event.spaceId === 'string') {
        targetSpaceId = event.spaceId
      }
      setNewFolder({ spaceId: targetSpaceId, tabId, parentId, draft: '' })
    }
  })

  if (!space) {
    return null
  }
  const defaultProfileId = space.defaultProfileId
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
  const submitSpaceRename = (): void => {
    if (!renamingSpace) {
      return
    }
    const name = renamingSpace.draft.trim()
    const targetId = renamingSpace.id
    setRenamingSpace(null)
    if (name) {
      void invoke('spaces.rename', { spaceId: targetId, name })
    }
  }
  const submitFolderRename = (): void => {
    if (!renamingFolder) {
      return
    }
    const name = renamingFolder.draft.trim()
    const targetId = renamingFolder.id
    setRenamingFolder(null)
    if (name) {
      void invoke('spaces.renameFolder', { folderId: targetId, name })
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
    void invoke('spaces.createFolder', {
      spaceId: target.spaceId,
      name,
      tabId: target.tabId,
      parentId: target.parentId
    })
  }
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
  const spaceEditing = Boolean(renamingSpace && renamingSpace.id === space.id)
  let spaceDraft = ''
  if (renamingSpace && spaceEditing) {
    spaceDraft = renamingSpace.draft
  }
  return (
    <header className="topbar" data-region="sidebar" data-testid="topbar">
      <div className="topbar-strip">
        <SpaceSwitcher
          space={space}
          editing={spaceEditing}
          draft={spaceDraft}
          onDraftChange={(value) => {
            setRenamingSpace((current) => {
              if (!current) {
                return current
              }
              return { ...current, draft: value }
            })
          }}
          onSubmit={submitSpaceRename}
          onCancel={() => setRenamingSpace(null)}
        />
        <EssentialsGrid view={view} />
        <span className="strip-pinned" data-testid="strip-pinned">
          {pinnedItems.map((item) => {
            if (item.type === 'folder') {
              const folder = view.folders.find((candidate) => candidate.id === item.id)
              if (!folder) {
                return null
              }
              const folderEditing = Boolean(renamingFolder && renamingFolder.id === folder.id)
              let folderDraft = ''
              if (renamingFolder && folderEditing) {
                folderDraft = renamingFolder.draft
              }
              return (
                <FolderChip
                  key={folder.id}
                  view={view}
                  folder={folder}
                  editing={folderEditing}
                  draft={folderDraft}
                  onDraftChange={(value) => {
                    setRenamingFolder((current) => {
                      if (!current) {
                        return current
                      }
                      return { ...current, draft: value }
                    })
                  }}
                  onSubmit={submitFolderRename}
                  onCancel={() => setRenamingFolder(null)}
                />
              )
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
                defaultProfileId={defaultProfileId}
                nextId={next}
                dropTarget={pinnedDrop}
                setDropTarget={setPinnedDrop}
                dropTo={dropPinnedTo}
              />
            )
          })}
          {newFolder ? (
            <NewFolderChip
              value={newFolder.draft}
              onChange={(value) => {
                setNewFolder((current) => {
                  if (!current) {
                    return current
                  }
                  return { ...current, draft: value }
                })
              }}
              onSubmit={submitNewFolder}
              onCancel={() => setNewFolder(null)}
            />
          ) : null}
        </span>
        <TabStrip view={view} spaceId={spaceId} defaultProfileId={defaultProfileId} />
        <IconButton icon="plus" label={t('New tab')} title={newTabTitle} className="strip-plus" onClick={() => void invoke('tabs.new')} />
        <span className="strip-drag-space" />
      </div>
      <div className="topbar-toolbar" data-part="nav-row">
        <NavButtons view={view} />
        <UrlBar view={view} />
        <TopNotices view={view} />
        <TopExtensionsMenu view={view} />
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
