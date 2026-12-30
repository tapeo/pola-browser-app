import type { ReactNode } from 'react'
import type { ThemeSlot, ThemeSummary, ThemesViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { Icon } from '@/shared/renderer/ui/Icon'
import { IconButton } from '@/shared/renderer/ui/components'

import { ThemeOrb } from './ThemeOrb'
import { selectedThemeId } from './themeSelection'

const SLOT_ORDER: ThemeSlot[] = ['light', 'dark']

function CssBadge({ customCss }: { customCss: boolean }): ReactNode {
  let className = 'theme-badge'
  let title = t('This theme uses custom CSS')
  if (!customCss) {
    className += ' off'
    title = t('This theme uses custom CSS, which is turned off')
  }
  return (
    <span className={className} title={title}>
      CSS
    </span>
  )
}

function slotsOf(theme: ThemeSummary): ThemeSlot[] {
  return SLOT_ORDER.filter((slot) => theme.supports.includes(slot))
}

function slotIsDimmed(themesView: ThemesViewState, slot: ThemeSlot): boolean {
  if (themesView.mode === 'system') {
    return false
  }
  return slot !== themesView.slot
}

interface ThemeCardProps {
  theme: ThemeSummary
  themesView: ThemesViewState
  onSelectSlot: (id: string, slot: ThemeSlot) => void
  onSelectAll: (id: string) => void
}

export function ThemeCard({ theme, themesView, onSelectSlot, onSelectAll }: ThemeCardProps): ReactNode {
  const canEdit = theme.source === 'user' && Boolean(theme.fileName)
  const canDuplicate = theme.source !== 'system'
  const hasIssues = theme.status === 'warning' && theme.issues.length > 0
  let issueTitle = ''
  if (hasIssues) {
    issueTitle = theme.issues.join(' ')
  }
  const selectAll = (): void => onSelectAll(theme.id)
  return (
    <div className="theme-card" role="group" aria-label={theme.name} onClick={selectAll}>
      <div className="theme-card-orbs">
        {slotsOf(theme).map((slot) => (
          <ThemeOrb
            key={slot}
            theme={theme}
            slot={slot}
            selected={selectedThemeId(themesView, slot) === theme.id}
            dimmed={slotIsDimmed(themesView, slot)}
            onSelect={(picked) => onSelectSlot(theme.id, picked)}
          />
        ))}
      </div>
      <div className="theme-card-footer">
        <button
          type="button"
          className="theme-card-title"
          aria-label={t('Use {name}', { name: theme.name })}
          onClick={(event) => {
            event.stopPropagation()
            selectAll()
          }}
        >
          <span className="theme-card-name">{theme.name}</span>
          {theme.hasCss && <CssBadge customCss={themesView.customCss} />}
          {hasIssues && (
            <span className="theme-card-warning" title={issueTitle}>
              <Icon name="warning" size={12} />
            </span>
          )}
        </button>
        <div
          className="theme-card-actions"
          onClick={(event) => {
            event.stopPropagation()
          }}
        >
          {canDuplicate && (
            <IconButton small icon="copy" label={t('Duplicate')} onClick={() => void invoke('themes.duplicate', { id: theme.id })} />
          )}
          {canEdit && (
            <IconButton small icon="edit" label={t('Edit')} onClick={() => void invoke('themes.openFile', { id: theme.id })} />
          )}
          {canEdit && (
            <IconButton small icon="trash" label={t('Remove')} onClick={() => void invoke('themes.remove', { id: theme.id })} />
          )}
        </div>
      </div>
    </div>
  )
}
