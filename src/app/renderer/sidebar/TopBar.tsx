import { useEffect, useMemo, useState } from 'react'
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
import { sidebarLines } from '@/features/spaces/shared/sidebarLines'
import type { SidebarLine } from '@/features/spaces/shared/sidebarLines'
import {
  EssentialsGrid,
  FolderChip,
  NewFolderChip,
  SpaceSwitcher,
  StripTab,
  TabIcon,
  TabStrip,
  dropMarkClass,
  dropMarkStyle,
  getDraggingFolder,
  getDraggingTab,
  prepareTabDrag,
  resolvePinnedDropPlan,
  sameDropPlan,
  setDraggingFolder,
  setDraggingTab,
  type DropPlanState
} from '@/features/spaces/renderer'
import { TopNotices } from './TopNotices'

interface PinnedIconProps {
  view: ViewState
  tab: TabView
  defaultProfileId: string
  depth: number
  mark: DropPlanState['plan']['mark']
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

function PinnedIcon({ view, tab, defaultProfileId, depth, mark }: PinnedIconProps): ReactNode {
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
  let className = 'strip-pin' + dropMarkClass(mark, id)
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
  let audioLabel = t('Mute')
  if (muted) {
    audioLabel = t('Unmute')
  }
  const style = dropMarkStyle(mark, id, depth)
  return (
    <button
      type="button"
      className={className}
      style={style}
      data-testid="strip-pin"
      data-pin-tab={id}
      data-flip-id={`tab:${id}`}
      data-strip-tab={id}
      data-line-kind="tab"
      data-line-id={id}
      data-line-depth={depth}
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

function hiddenTabCounts(lines: SidebarLine[], activeTabId: string | null): Record<string, number> {
  const counts: Record<string, number> = {}
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    if (line.kind !== 'folder') {
      continue
    }
    let count = 0
    for (let next = index + 1; next < lines.length; next += 1) {
      const candidate = lines[next]
      if (candidate.depth <= line.depth) {
        break
      }
      if (candidate.kind === 'tab' && candidate.id !== activeTabId) {
        count += 1
      }
    }
    counts[line.id] = count
  }
  return counts
}

export function TopBar({ view }: { view: ViewState }): ReactNode {
  const [dropPlan, setDropPlan] = useState<DropPlanState | null>(null)
  const [renamingSpace, setRenamingSpace] = useState<RenameState | null>(null)
  const [renamingFolder, setRenamingFolder] = useState<RenameState | null>(null)
  const [newFolder, setNewFolder] = useState<NewFolderState | null>(null)
  const space = view.spaces.find((item) => item.id === view.activeSpaceId)
  const spaceId = space ? space.id : ''
  const visibleLines = useMemo(
    () =>
      sidebarLines(
        { folders: view.folders, placements: view.placements, tabs: view.tabs, activeTabId: view.activeTabId },
        spaceId
      ),
    [view.folders, view.placements, view.tabs, view.activeTabId, spaceId]
  )
  const fullLines = useMemo(() => {
    const openFolders = view.folders.map((folder) => ({ ...folder, collapsed: false }))
    return sidebarLines(
      { folders: openFolders, placements: view.placements, tabs: view.tabs, activeTabId: view.activeTabId },
      spaceId
    )
  }, [view.folders, view.placements, view.tabs, view.activeTabId, spaceId])
  const hiddenCounts = useMemo(
    () => hiddenTabCounts(fullLines, view.activeTabId),
    [fullLines, view.activeTabId]
  )



  useEffect(() => {
    setDropPlan(null)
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

  const openFolderChain = (folderId: string, includeSelf: boolean): void => {
    const folder = view.folders.find((item) => item.id === folderId)
    if (!folder) {
      return
    }
    if (includeSelf && folder.collapsed) {
      void invoke('spaces.toggleFolder', { folderId: folder.id })
    }
    let parentId = folder.parentId ?? null
    while (parentId) {
      const parent = view.folders.find((item) => item.id === parentId)
      if (!parent) {
        break
      }
      if (parent.collapsed) {
        void invoke('spaces.toggleFolder', { folderId: parent.id })
      }
      parentId = parent.parentId ?? null
    }
  }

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
      if (folder && folder.spaceId === view.activeSpaceId) {
        openFolderChain(folder.id, false)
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
      if (parentId !== null) {
        openFolderChain(parentId, true)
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
  const spaceFolders = view.folders.filter((folder) => folder.spaceId === spaceId)
  const dropMark = dropPlan ? dropPlan.plan.mark : null
  let intoFolderId: string | null = null
  if (dropPlan) {
    intoFolderId = dropPlan.plan.intoFolderId
  }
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
  const handleLineDragOver = (event: DragEvent<HTMLDivElement>): void => {
    if (!getDraggingTab() && !getDraggingFolder()) {
      return
    }
    event.preventDefault()
    const next = resolvePinnedDropPlan(event.currentTarget, view, spaceFolders, spaceId, event.clientX, 'horizontal')
    setDropPlan((current) => {
      if (sameDropPlan(current, next)) {
        return current
      }
      return next
    })
  }
  const handleLineDragLeave = (event: DragEvent<HTMLDivElement>): void => {
    const next = event.relatedTarget as Node | null
    if (next && event.currentTarget.contains(next)) {
      return
    }
    setDropPlan(null)
  }
  const handleLineDrop = (event: DragEvent<HTMLDivElement>): void => {
    const tabId = getDraggingTab()
    const folderId = getDraggingFolder()
    if (!tabId && !folderId) {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    const next = resolvePinnedDropPlan(event.currentTarget, view, spaceFolders, spaceId, event.clientX, 'horizontal')
    setDropPlan(null)
    if (tabId) {
      setDraggingTab(null)
      if (next && next.kind === 'tab') {
        void invoke('tabs.moveTab', {
          tabId,
          kind: 'pinned',
          spaceId,
          folderId: next.plan.folderId,
          beforeTabId: next.plan.beforeTabId,
          beforeFolderId: next.plan.beforeFolderId
        })
      }
      return
    }
    if (folderId) {
      setDraggingFolder(null)
      if (next && next.kind === 'folder') {
        void invoke('spaces.moveFolder', {
          folderId,
          parentId: next.plan.parentId,
          beforeFolderId: next.plan.beforeFolderId,
          beforeTabId: next.plan.beforeTabId
        })
      }
    }
  }
  const spaceEditing = Boolean(renamingSpace && renamingSpace.id === space.id)
  let spaceDraft = ''
  if (renamingSpace && spaceEditing) {
    spaceDraft = renamingSpace.draft
  }
  const visibleKeys = new Set(visibleLines.map((line) => `${line.kind}:${line.id}`))
  const lineItems: ReactNode[] = fullLines.map((line) => {
    if (line.kind === 'folder') {
      const folder = view.folders.find((item) => item.id === line.id) ?? line.folder
      const folderEditing = Boolean(renamingFolder && renamingFolder.id === line.id)
      let folderDraft = ''
      if (renamingFolder && folderEditing) {
        folderDraft = renamingFolder.draft
      }
      return (
        <FolderChip
          key={`folder:${line.id}`}
          folder={folder}
          depth={line.depth}
          editing={folderEditing}
          draft={folderDraft}
          dropOver={intoFolderId === line.id}
          mark={dropMark}
          collapsed={!visibleKeys.has(`folder:${line.id}`)}
          hiddenCount={hiddenCounts[line.id] ?? 0}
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
    const tab = view.tabs[line.id]
    if (!tab) {
      return null
    }
    if (line.folderId === null && line.depth === 0) {
      return (
        <PinnedIcon
          key={`tab:${line.id}`}
          view={view}
          tab={tab}
          defaultProfileId={defaultProfileId}
          depth={line.depth}
          mark={dropMark}
        />
      )
    }
    return (
      <StripTab
        key={`tab:${line.id}`}
        view={view}
        tab={tab}
        defaultProfileId={defaultProfileId}
        depth={line.depth}
        inFolder={line.folderId !== null}
        mark={dropMark}
        collapsed={!visibleKeys.has(`tab:${line.id}`)}
      />
    )
  })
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
        <TabStrip
          view={view}
          spaceId={spaceId}
          defaultProfileId={defaultProfileId}
          onLineDragOver={handleLineDragOver}
          onLineDragLeave={handleLineDragLeave}
          onLineDrop={handleLineDrop}
        >
          {lineItems}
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
        </TabStrip>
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
