import type { ReactNode } from 'react'
import { useState } from 'react'
import type { Folder, ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { Icon } from '@/shared/renderer/ui/Icon'
import { isDescendant } from '../shared/folderTree'
import { TabIcon } from './TabIcon'
import { getDraggingTab, setDraggingTab } from './drag'

interface Props {
  view: ViewState
  folder: Folder
  editing: boolean
  draft: string
  onDraftChange: (value: string) => void
  onSubmit: () => void
  onCancel: () => void
}

interface NewFolderChipProps {
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
  onCancel: () => void
}

export function NewFolderChip({ value, onChange, onSubmit, onCancel }: NewFolderChipProps): ReactNode {
  return (
    <span className="strip-folder strip-folder-new">
      <span className="strip-folder-icon" aria-hidden="true">
        <Icon name="folder" size={14} />
      </span>
      <input
        className="strip-inline-input strip-folder-input"
        autoFocus
        aria-label={t('Folder name')}
        placeholder={t('Folder name')}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onCancel}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            onSubmit()
          } else if (event.key === 'Escape') {
            event.preventDefault()
            onCancel()
          }
        }}
      />
    </span>
  )
}

export function FolderChip({ view, folder, editing, draft, onDraftChange, onSubmit, onCancel }: Props): ReactNode {
  const [over, setOver] = useState(false)
  if (editing) {
    return (
      <span className="strip-folder strip-folder-editing">
        <span className="strip-folder-icon" aria-hidden="true">
          <Icon name="folder" size={14} />
        </span>
        <input
          className="strip-inline-input strip-folder-input"
          autoFocus
          aria-label={t('Folder name')}
          placeholder={t('Folder name')}
          value={draft}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => onDraftChange(event.target.value)}
          onBlur={onCancel}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              onSubmit()
            } else if (event.key === 'Escape') {
              event.preventDefault()
              onCancel()
            }
          }}
        />
      </span>
    )
  }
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
      onClick={(event) => {
        const rect = event.currentTarget.getBoundingClientRect()
        void invoke('spaces.folderMenu', {
          folderId: folder.id,
          anchor: { x: rect.left, y: rect.top, width: rect.width, height: rect.height }
        })
      }}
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
