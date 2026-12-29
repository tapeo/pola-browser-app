import type { ReactNode } from 'react'
import type { Space } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { Icon } from '@/shared/renderer/ui/Icon'

interface Props {
  space: Space
}

export function SpaceSwitcher({ space }: Props): ReactNode {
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
