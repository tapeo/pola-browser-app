import type { ReactNode } from 'react'
import type { ThemeSlot, ThemeSummary } from '@/shared/common/types'
import { t } from '@/shared/renderer/i18n'
import { Icon, type IconName } from '@/shared/renderer/ui/Icon'

import { otherSlot } from './themeSelection'

export function orbBackground(theme: ThemeSummary, slot: ThemeSlot): string {
  let palette = theme.preview[slot]
  if (!palette) {
    palette = theme.preview[otherSlot(slot)]
  }
  if (!palette) {
    return 'var(--fill-3)'
  }
  return `radial-gradient(circle at 32% 28%, ${palette.accent} 0%, ${palette.sidebar} 62%, ${palette.page} 100%)`
}

function slotIcon(slot: ThemeSlot): IconName {
  if (slot === 'dark') {
    return 'moon'
  }
  return 'sun'
}

interface ThemeOrbProps {
  theme: ThemeSummary
  slot: ThemeSlot
  selected: boolean
  dimmed: boolean
  onSelect: (slot: ThemeSlot) => void
}

export function ThemeOrb({ theme, slot, selected, dimmed, onSelect }: ThemeOrbProps): ReactNode {
  let dimmedValue = 'false'
  if (dimmed) {
    dimmedValue = 'true'
  }
  const label = t('Use {name} for {slot} mode', { name: theme.name, slot: t(slot) })
  return (
    <button
      type="button"
      className="theme-orb"
      aria-pressed={selected}
      aria-label={label}
      title={label}
      data-dimmed={dimmedValue}
      onClick={(event) => {
        event.stopPropagation()
        onSelect(slot)
      }}
    >
      <span className="theme-orb-circle" style={{ background: orbBackground(theme, slot) }}>
        <span className="theme-orb-badge">
          <Icon name={slotIcon(slot)} size={10} />
        </span>
      </span>
    </button>
  )
}
