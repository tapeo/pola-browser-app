import type { ReactNode } from 'react'
import type { SuggestionItem } from '../shared/types'
import { Icon } from '@/shared/renderer/ui/Icon'
import './suggestions.css'

interface Props {
  id: string
  labelledBy?: string
  items: SuggestionItem[]
  selectedIndex: number
  variant: 'panel' | 'compact'
  onHover: (index: number) => void
  onSelect: (item: SuggestionItem) => void
}

export function SuggestionList({ id, labelledBy, items, selectedIndex, variant, onHover, onSelect }: Props) {
  if (items.length === 0) {
    return null
  }
  return (
    <div
      id={id}
      className={`suggestion-list suggestion-list-${variant}`}
      role="listbox"
      aria-label={labelledBy ? undefined : 'Suggestions'}
      aria-labelledby={labelledBy}
    >
      {items.map((item, index) => {
        const selected = index === selectedIndex
        let title = ''
        let secondary = ''
        if (item.kind === 'query') {
          title = item.query
        } else {
          title = item.title.trim() || item.displayUrl
          if (item.title.trim()) {
            secondary = item.displayUrl
          }
        }
        let tabLabel: string | undefined
        let unloaded = false
        if (item.kind === 'tab') {
          tabLabel = `Switch to tab: ${title}`
          if (!item.inActiveSpace && item.spaceName) {
            tabLabel += `, in ${item.spaceName}`
          }
          if (!item.loaded) {
            unloaded = true
            tabLabel += ', unloaded'
          }
        }
        let tabPart: ReactNode = null
        if (item.kind === 'tab') {
          if (variant === 'compact') {
            if (!item.inActiveSpace && item.spaceName) {
              tabPart = (
                <span className="suggestion-tab-marker" title={`Switch to tab in ${item.spaceName}`}>
                  {item.spaceEmoji || item.spaceName}
                </span>
              )
            } else {
              tabPart = (
                <span className="suggestion-tab-marker" title="Switch to tab" aria-hidden="true">
                  <Icon name="swap" size={12} />
                </span>
              )
            }
          } else if (!item.inActiveSpace && item.spaceName) {
            tabPart = (
              <span className="suggestion-tab-badge">
                {item.spaceEmoji ? `${item.spaceEmoji} ` : ''}
                {item.spaceName}
              </span>
            )
          } else {
            tabPart = <span className="suggestion-tab-badge">Switch</span>
          }
        }
        let showSecondary = secondary.length > 0
        if (item.kind === 'tab' && variant === 'compact') {
          showSecondary = false
        }
        return (
          <div
            key={item.id}
            id={`${id}-option-${index}`}
            className="suggestion-row"
            role="option"
            aria-selected={selected}
            aria-label={tabLabel}
            data-unloaded={unloaded ? 'true' : undefined}
            onMouseDown={(event) => event.preventDefault()}
            onMouseEnter={() => onHover(index)}
            onClick={() => onSelect(item)}
          >
            <span className="suggestion-icon" aria-hidden="true">
              {item.kind === 'query' ? (
                <Icon name="search" size={14} />
              ) : item.favicon ? (
                <img className="suggestion-favicon" src={item.favicon} alt="" />
              ) : (
                <Icon name="globe" size={14} />
              )}
            </span>
            <span className="suggestion-title">{title}</span>
            {showSecondary ? <span className="suggestion-url">{secondary}</span> : null}
            {tabPart}
          </div>
        )
      })}
    </div>
  )
}
