import { useEffect, useRef, useState } from 'react'
import type { Dispatch, DragEvent, SetStateAction } from 'react'
import type { Folder, TabView, ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { Icon } from '@/shared/renderer/ui/Icon'
import { TabRow } from './TabRow'
import { setDraggingFolder } from './drag'
import { dropMarkClass, dropMarkStyle } from './dropMark'
import { sortedTabs } from './tabList'
import { childFolders, folderDepth, folderSubtreeIds } from '../shared/folderTree'
import type { DropMark } from '../shared/sidebarDrop'
import { FolderBody } from './FolderBody'
import { FolderNewInput } from './FolderNewInput'

export interface NewFolderState {
  tabId: string | null
  parentId: string | null
}

export interface FolderDnd {
  dropMark: DropMark | null
  intoFolderId: string | null
}

interface Props {
  view: ViewState
  folder: Folder
  depth: number
  folders: Folder[]
  spaceId: string
  defaultProfileId: string
  renamingFolder: string | null
  setRenamingFolder: (folderId: string | null) => void
  folderDraft: string
  setFolderDraft: (value: string) => void
  newFolder: NewFolderState | null
  setNewFolder: Dispatch<SetStateAction<NewFolderState | null>>
  dnd: FolderDnd
}

export function FolderItem(props: Props) {
  const {
    view,
    folder,
    depth,
    folders,
    spaceId,
    defaultProfileId,
    renamingFolder,
    setRenamingFolder,
    folderDraft,
    setFolderDraft,
    newFolder,
    setNewFolder,
    dnd
  } = props
  const [dragging, setDragging] = useState(false)
  const [optimisticCollapsed, setOptimisticCollapsed] = useState<boolean | null>(null)
  const previousCollapsedRef = useRef(folder.collapsed)
  const lineDepth = depth - 1
  useEffect(() => {
    if (previousCollapsedRef.current === folder.collapsed) {
      return
    }
    previousCollapsedRef.current = folder.collapsed
    setOptimisticCollapsed(null)
  }, [folder.collapsed])
  const collapsed = optimisticCollapsed === null ? folder.collapsed : optimisticCollapsed
  const toggleFolder = () => {
    const next = !collapsed
    setOptimisticCollapsed(next)
    void invoke('spaces.toggleFolder', { folderId: folder.id }).then((result) => {
      if (!result.ok) {
        setOptimisticCollapsed(null)
      }
    })
  }

  const subtree = new Set(folderSubtreeIds(folders, folder.id))
  let totalTabs = 0
  let hasLoadedTab = false
  for (const [tabId, placement] of Object.entries(view.placements)) {
    if (placement.kind !== 'pinned' || !placement.folderId || !subtree.has(placement.folderId)) {
      continue
    }
    const tab = view.tabs[tabId]
    if (!tab) {
      continue
    }
    totalTabs += 1
    if (tab.runtime.loaded) {
      hasLoadedTab = true
    }
  }

  const ownTabs = sortedTabs(view, (tabId) => {
    const placement = view.placements[tabId]
    return placement.kind === 'pinned' && placement.folderId === folder.id
  })
  const children = childFolders(folders, spaceId, folder.id)

  let activeInside: TabView | null = null
  let activeInsideDepth = lineDepth + 1
  if (collapsed && view.activeTabId) {
    const placement = view.placements[view.activeTabId]
    if (placement && placement.kind === 'pinned' && placement.folderId && subtree.has(placement.folderId)) {
      const tab = view.tabs[view.activeTabId]
      if (tab) {
        activeInside = tab
        activeInsideDepth = folderDepth(folders, placement.folderId)
      }
    }
  }

  let className = 'folder'
  if (dragging) {
    className += ' dragging'
  }
  const isRenaming = renamingFolder === folder.id
  const showNewFolderInput = Boolean(newFolder && newFolder.parentId === folder.id && !collapsed)
  const isInactive = !hasLoadedTab && !isRenaming
  let headerClassName = 'folder-header'
  headerClassName += dropMarkClass(dnd.dropMark, folder.id)
  if (dnd.intoFolderId === folder.id) {
    headerClassName += ' drop-into'
  }
  if (isInactive) {
    headerClassName += ' inactive'
  }
  let inactiveFlag = 'false'
  if (isInactive) {
    inactiveFlag = 'true'
  }
  const headerStyle = dropMarkStyle(dnd.dropMark, folder.id, lineDepth)

  const submitNewFolder = (name: string) => {
    const pending = newFolder
    setNewFolder(null)
    setFolderDraft('')
    if (!name || !pending) {
      return
    }
    void invoke('spaces.createFolder', {
      spaceId,
      name,
      tabId: pending.tabId,
      parentId: pending.parentId
    })
  }

  const cancelNewFolder = () => {
    setNewFolder(null)
    setFolderDraft('')
  }

  let collapsedRow = null
  if (collapsed && activeInside) {
    collapsedRow = (
      <div className="folder-children">
        <TabRow
          view={view}
          tab={activeInside}
          defaultProfileId={defaultProfileId}
          lineDepth={activeInsideDepth}
          dropMark={dnd.dropMark}
        />
      </div>
    )
  }

  return (
    <div
      className={className}
      data-testid="folder"
      data-folder-id={folder.id}
      data-depth={depth}
    >
      <div
        className={headerClassName}
        style={headerStyle}
        data-testid="folder-header"
        data-part="folder-header"
        data-flip-id={`folder:${folder.id}`}
        data-open={collapsed ? 'false' : 'true'}
        data-inactive={inactiveFlag}
        data-line-kind="folder"
        data-line-id={folder.id}
        data-line-depth={lineDepth}
        draggable={!isRenaming}
        onDragStart={(event: DragEvent) => {
          if (isRenaming) {
            event.preventDefault()
            return
          }
          setDragging(true)
          setDraggingFolder(folder.id)
          event.dataTransfer.effectAllowed = 'move'
          event.dataTransfer.setData('text/plain', folder.id)
        }}
        onDragEnd={() => {
          setDragging(false)
          setDraggingFolder(null)
        }}
        onClick={toggleFolder}
        onContextMenu={(event) => {
          event.preventDefault()
          void invoke('spaces.contextMenu', { kind: 'folder', id: folder.id })
        }}
      >
        <span className="folder-icon">
          <Icon name="folder" size={14} className="folder-icon-closed" />
          <Icon name="folderOpen" size={14} className="folder-icon-open" />
        </span>
        {isRenaming ? (
          <input
            className="inline-input"
            autoFocus
            value={folderDraft}
            onClick={(event) => event.stopPropagation()}
            onChange={(event) => setFolderDraft(event.target.value)}
            onBlur={() => setRenamingFolder(null)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                const name = folderDraft.trim()
                setRenamingFolder(null)
                if (name) {
                  void invoke('spaces.renameFolder', { folderId: folder.id, name })
                }
              } else if (event.key === 'Escape') {
                setRenamingFolder(null)
              }
            }}
          />
        ) : (
          <span className="folder-name">{folder.name}</span>
        )}
        <span className="folder-count">{totalTabs}</span>
      </div>
      <FolderBody open={!collapsed} collapsed={collapsedRow}>
        <div className="folder-children">
          {children.map((child) => (
            <FolderItem
              key={child.id}
              view={view}
              folder={child}
              depth={depth + 1}
              folders={folders}
              spaceId={spaceId}
              defaultProfileId={defaultProfileId}
              renamingFolder={renamingFolder}
              setRenamingFolder={setRenamingFolder}
              folderDraft={folderDraft}
              setFolderDraft={setFolderDraft}
              newFolder={newFolder}
              setNewFolder={setNewFolder}
              dnd={dnd}
            />
          ))}
          {showNewFolderInput && newFolder ? (
            <FolderNewInput
              value={folderDraft}
              onChange={setFolderDraft}
              onCancel={cancelNewFolder}
              onSubmit={submitNewFolder}
            />
          ) : null}
          {ownTabs.map((tab) => (
            <TabRow
              key={tab.record.id}
              view={view}
              tab={tab}
              defaultProfileId={defaultProfileId}
              lineDepth={depth}
              dropMark={dnd.dropMark}
            />
          ))}
        </div>
      </FolderBody>
    </div>
  )
}
