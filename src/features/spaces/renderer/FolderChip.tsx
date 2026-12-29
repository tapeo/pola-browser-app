import type { ReactNode } from 'react'
import { useState } from 'react'
import type { Folder, ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { Icon } from '@/shared/renderer/ui/Icon'
import { isDescendant } from '../shared/folderTree'
import { TabIcon } from './TabIcon'
import { getDraggingTab, setDraggingTab } from './drag'

interface Props {
  view: ViewState
  folder: Folder
}

export function FolderChip({ view, folder }: Props): ReactNode {
  const [over, setOver] = useState(false)
  const activeTab = view.activeTabId ? view.tabs[view.activeTabId] : null
  const activePlacement = view.activeTabId ? view.placements[view.activeTabId] : null
  let activeInside = false
  if (activePlacement && activePlacement.kind === 'pinned' && activePlacement.folderId) {
    activeInside =
      activePlacement.folderId === folder.id ||
      isDescendant(view.folders, activePlacement.folderId, folder.id)
  }
  let className = 'strip-folder'
  if (over) {
    className += ' drop-over'
  }
  return (
    <button
      type="button"
      className={className}
      data-part="folder-header"
      data-open="false"
      data-testid="strip-folder"
      title={folder.name}
      aria-label={folder.name}
      onClick={() => void invoke('spaces.folderMenu', { folderId: folder.id })}
      onContextMenu={(event) => {
        event.preventDefault()
        void invoke('spaces.contextMenu', { kind: 'folder', id: folder.id })
      }}
      onDragOver={(event) => {
        if (!getDraggingTab()) {
          return
        }
        event.preventDefault()
        event.stopPropagation()
        setOver(true)
      }}
      onDragLeave={() => {
        setOver(false)
      }}
      onDrop={(event) => {
        const tabId = getDraggingTab()
        if (!tabId) {
          return
        }
        event.preventDefault()
        event.stopPropagation()
        setDraggingTab(null)
        setOver(false)
        void invoke('tabs.moveTab', {
          tabId,
          kind: 'pinned',
          spaceId: folder.spaceId,
          folderId: folder.id,
          beforeTabId: null
        })
      }}
    >
      <span className="strip-folder-icon" aria-hidden="true">
        <Icon name="folder" size={14} />
      </span>
      <span className="strip-folder-name">{folder.name}</span>
      {activeInside && activeTab ? (
        <span className="strip-folder-active" title={activeTab.record.title || activeTab.record.url}>
          <TabIcon tab={activeTab} />
        </span>
      ) : null}
      <span className="strip-folder-chevron" aria-hidden="true">
        <Icon name="chevronDown" size={11} />
      </span>
    </button>
  )
}
