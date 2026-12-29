import type { ReactNode } from 'react'
import type { Space } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { Icon } from '@/shared/renderer/ui/Icon'

interface Props {
  space: Space
  editing: boolean
  draft: string
  onDraftChange: (value: string) => void
  onSubmit: () => void
  onCancel: () => void
}

export function SpaceSwitcher({ space, editing, draft, onDraftChange, onSubmit, onCancel }: Props): ReactNode {
  if (editing) {
    return (
      <span className="space-switcher space-switcher-editing">
        <span className="space-switcher-emoji" aria-hidden="true">
          {space.emoji}
        </span>
        <input
          className="strip-inline-input space-switcher-input"
          autoFocus
          aria-label={t('Space name')}
          placeholder={t('Space name')}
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
  return (
    <button
      type="button"
      className="space-switcher"
      data-testid="space-switcher"
      title={t('Switch space')}
      aria-label={t('Switch space')}
      onClick={() => void invoke('spaces.switchMenu')}
      onContextMenu={(event) => {
        event.preventDefault()
        void invoke('spaces.contextMenu', { kind: 'space', id: space.id })
      }}
    >
      <span className="space-switcher-emoji" aria-hidden="true">
        {space.emoji}
      </span>
      <span className="space-switcher-name">{space.name}</span>
      <Icon name="chevronDown" size={12} />
    </button>
  )
}
