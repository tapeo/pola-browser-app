import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import type { ThemeSlot, ThemeSummary, ThemesViewState } from '@/shared/common/types'
import { t } from '@/shared/renderer/i18n'
import { Icon } from '@/shared/renderer/ui/Icon'
import { IconButton } from '@/shared/renderer/ui/components'

import { neighborTheme, supportedSlot, usedSlots } from './themeSelection'

function cardStatus(theme: ThemeSummary, themesView: ThemesViewState): string {
  if (theme.status === 'error') {
    return t('Error')
  }
  const used = usedSlots(theme, themesView)
  if (used.length === 0) {
    return ''
  }
  if (used.length === theme.supports.length) {
    return t('In use')
  }
  if (used[0] === 'light') {
    return t('Light')
  }
  return t('Dark')
}

function CardArt({ theme, slot }: { theme: ThemeSummary; slot: ThemeSlot }): ReactNode {
  const [chrome, surface, accent, label] = theme.swatches[supportedSlot(theme, slot)]
  if (theme.status === 'error') {
    return (
      <span className="theme-card-art broken" aria-hidden="true">
        <Icon name="warning" />
      </span>
    )
  }
  return (
    <span className="theme-card-art" aria-hidden="true">
      <span className="theme-card-side" style={{ background: chrome }}>
        <span className="theme-card-line" style={{ background: label }} />
        <span className="theme-card-line" style={{ background: label }} />
        <span className="theme-card-line" style={{ background: label }} />
      </span>
      <span className="theme-card-page" style={{ background: surface }}>
        <span className="theme-card-accent" style={{ background: accent }} />
      </span>
    </span>
  )
}

interface ThemeCardProps {
  theme: ThemeSummary
  slot: ThemeSlot
  status: string
  selected: boolean
  onSelect: (id: string) => void
}

function ThemeCard({ theme, slot, status, selected, onSelect }: ThemeCardProps): ReactNode {
  let label = theme.name
  if (status) {
    label += `, ${status}`
  }
  return (
    <label className="theme-card" data-selected={String(selected)}>
      <input
        type="radio"
        className="theme-card-radio"
        name="theme"
        value={theme.id}
        checked={selected}
        disabled={theme.status === 'error'}
        aria-label={label}
        onChange={() => onSelect(theme.id)}
      />
      <CardArt theme={theme} slot={slot} />
      <span className="theme-card-name">{theme.name}</span>
      {Boolean(status) && <span className="theme-card-status">{status}</span>}
    </label>
  )
}

function useCenteredCard(selectedId: string): React.RefObject<HTMLDivElement | null> {
  const stripRef = useRef<HTMLDivElement>(null)
  const settled = useRef(false)
  useEffect(() => {
    const strip = stripRef.current
    const card = strip?.querySelector<HTMLElement>("[data-selected='true']")
    if (!strip || !card) {
      return
    }
    let behavior: ScrollBehavior = 'instant'
    if (settled.current && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      behavior = 'smooth'
    }
    settled.current = true
    strip.scrollTo({ left: card.offsetLeft - (strip.clientWidth - card.offsetWidth) / 2, behavior })
  }, [selectedId])
  return stripRef
}

interface ThemeSliderProps {
  themes: ThemeSummary[]
  themesView: ThemesViewState
  selectedId: string
  onSelect: (id: string) => void
}

export function ThemeSlider({ themes, themesView, selectedId, onSelect }: ThemeSliderProps): ReactNode {
  const stripRef = useCenteredCard(selectedId)
  const slot = themesView.slot
  const previous = neighborTheme(themes, selectedId, -1)
  const next = neighborTheme(themes, selectedId, 1)
  const step = (theme: ThemeSummary | undefined): void => {
    if (theme) {
      onSelect(theme.id)
    }
  }
  return (
    <div className="theme-slider">
      <IconButton icon="back" label={t('Previous theme')} disabled={!previous} onClick={() => step(previous)} />
      <div ref={stripRef} className="theme-strip" role="radiogroup" aria-label={t('Theme')}>
        {themes.map((theme) => (
          <ThemeCard
            key={`${theme.source}:${theme.id}`}
            theme={theme}
            slot={slot}
            status={cardStatus(theme, themesView)}
            selected={theme.id === selectedId}
            onSelect={onSelect}
          />
        ))}
      </div>
      <IconButton icon="forward" label={t('Next theme')} disabled={!next} onClick={() => step(next)} />
    </div>
  )
}
