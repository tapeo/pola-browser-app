import type { ReactNode } from 'react'
import type { Folder } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { Icon } from '@/shared/renderer/ui/Icon'
import type { DropMark } from '../shared/sidebarDrop'
import { dropMarkClass, dropMarkStyle } from './dropMark'

interface Props {
  folder: Folder
  depth: number
  editing: boolean
  draft: string
  dropOver: boolean
  mark: DropMark | null
  collapsed: boolean
  hiddenCount: number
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

export function FolderChip({
  folder,
  depth,
  editing,
  draft,
  dropOver,
  mark,
  collapsed,
  hiddenCount,
  onDraftChange,
  onSubmit,
  onCancel
}: Props): ReactNode {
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
  const open = !folder.collapsed
  let className = 'strip-folder' + dropMarkClass(mark, folder.id)
  if (dropOver) {
    className += ' drop-over'
  }
  if (collapsed) {
    className += ' collapsed'
  }
  const style = dropMarkStyle(mark, folder.id, depth)
  return (
    <button
      type="button"
      className={className}
      style={style}
      data-part="folder-header"
      data-open={open ? 'true' : 'false'}
      data-collapsed={collapsed ? '' : undefined}
      data-flip-id={`folder:${folder.id}`}
      data-line-kind="folder"
      data-line-id={folder.id}
      data-line-depth={depth}
      data-testid="strip-folder"
      title={folder.name}
      aria-label={folder.name}
      aria-expanded={open}
      onClick={() => void invoke('spaces.toggleFolder', { folderId: folder.id })}
      onContextMenu={(event) => {
        event.preventDefault()
        void invoke('spaces.contextMenu', { kind: 'folder', id: folder.id })
      }}
    >
      <span className="strip-folder-icon" aria-hidden="true">
        <Icon name="folder" size={14} className="strip-folder-closed" />
        <Icon name="folderOpen" size={14} className="strip-folder-open" />
      </span>
      <span className="strip-folder-name">{folder.name}</span>
      {hiddenCount > 0 ? (
        <span className="strip-folder-count" aria-hidden="true">
          {hiddenCount}
        </span>
      ) : null}
    </button>
  )
}
