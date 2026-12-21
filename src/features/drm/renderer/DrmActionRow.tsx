import type { ReactNode } from 'react'

import { Icon } from '@/shared/renderer/ui/Icon'

interface DrmActionRowProps {
  title: string
  accessibleLabel?: string
  note?: string
  status?: string | null
  leading?: ReactNode
  disabled: boolean
  onSelect: () => void
}

export function DrmActionRow({ title, accessibleLabel, note, status, leading, disabled, onSelect }: DrmActionRowProps) {
  let noteNode: ReactNode = null
  if (note) {
    noteNode = <span className="drm-row-note">{note}</span>
  }
  let trailing: ReactNode = <Icon name="chevronRight" size={14} />
  if (status) {
    trailing = status
  }
  return (
    <button type="button" className="drm-row" aria-label={accessibleLabel} disabled={disabled} onClick={onSelect}>
      {leading}
      <span className="drm-row-text">
        <span>{title}</span>
        {noteNode}
      </span>
      <span className="drm-row-trailing">{trailing}</span>
    </button>
  )
}
