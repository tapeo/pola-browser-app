import type { DragEvent, ReactNode } from 'react'
import type { SuggestionItem } from '../shared/types'
import { t } from '@/shared/renderer/i18n'
import { Icon } from '@/shared/renderer/ui/Icon'
import './suggestions.css'

export interface SuggestionListSection {
  key: string
  label?: string
  items: SuggestionItem[]
}

interface Props {
  id: string
  labelledBy?: string
  items?: SuggestionItem[]
  sections?: SuggestionListSection[]
  selectedIndex: number
  variant: 'panel' | 'compact'
  onHover: (index: number) => void
  onSelect: (item: SuggestionItem) => void
  onTabDragPrepare?: () => void
  onTabDragStart?: (tabId: string) => void
  onTabDragEnd?: (tabId: string) => void
  draggingTabId?: string | null
}

export function SuggestionList({
  id,
  labelledBy,
  items,
  sections,
  selectedIndex,
  variant,
  onHover,
  onSelect,
  onTabDragPrepare,
  onTabDragStart,
  onTabDragEnd,
  draggingTabId
}: Props) {
  const flatItems = sections ? sections.flatMap((section) => section.items) : items ?? []
  if (flatItems.length === 0) {
    return null
  }

  const renderRow = (item: SuggestionItem, index: number) => {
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
    if (item.kind === 'tab') {
      tabLabel = t('Switch to tab: {title}', { title })
      if (!item.inActiveSpace && item.spaceName) {
        tabLabel += `, in ${item.spaceName}`
      }
      if (!item.loaded) {
        tabLabel += `, ${t('unloaded')}`
      }
    }
    let tabPart: ReactNode = null
    if (item.kind === 'tab') {
      if (variant === 'compact') {
        if (!item.inActiveSpace && item.spaceName) {
          tabPart = (
            <span className="suggestion-tab-marker" title={t('Switch to tab in {space}', { space: item.spaceName })}>
              {item.spaceEmoji || item.spaceName}
            </span>
          )
        } else {
          tabPart = (
            <span className="suggestion-tab-marker" title={t('Switch to tab')} aria-hidden="true">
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
      }
    }
    let showSecondary = secondary.length > 0
    if (item.kind === 'tab' && variant === 'compact') {
      showSecondary = false
    }
    let tabId: string | null = null
    if (item.kind === 'tab') {
      tabId = item.tabId
    }
    let draggable = false
    let onPointerDown: (() => void) | undefined
    let onDragStart: ((event: DragEvent<HTMLDivElement>) => void) | undefined
    let onDragEnd: (() => void) | undefined
    if (tabId !== null && onTabDragStart !== undefined) {
      draggable = true
      const dragTabId = tabId
      const start = onTabDragStart
      const end = onTabDragEnd
      if (onTabDragPrepare) {
        onPointerDown = onTabDragPrepare
      }
      onDragStart = (event) => {
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('text/plain', dragTabId)
        start(dragTabId)
      }
      if (end) {
        onDragEnd = () => {
          end(dragTabId)
        }
      }
    }
    let rowClass = 'suggestion-row'
    if (draggable) {
      rowClass += ' draggable'
    }
    if (tabId !== null && draggingTabId !== null && draggingTabId !== undefined && tabId === draggingTabId) {
      rowClass += ' dragging'
    }
    return (
      <div
        key={`${item.id}:${index}`}
        id={`${id}-option-${index}`}
        className={rowClass}
        role="option"
        aria-selected={selected}
        aria-label={tabLabel}
        data-tab-id={tabId ?? undefined}
        draggable={draggable}
        onPointerDown={onPointerDown}
        onMouseDown={(event) => {
          if (!draggable) {
            event.preventDefault()
          }
        }}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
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
  }

  let content: ReactNode
  if (sections && sections.length > 0) {
    let offset = 0
    content = sections.map((section) => {
      const start = offset
      offset += section.items.length
      const labelId = section.label ? `${id}-${section.key}-label` : undefined
      return (
        <div
          key={section.key}
          className="suggestion-section"
          role={section.label ? 'group' : undefined}
          aria-labelledby={labelId}
        >
          {section.label ? (
            <div id={labelId} className="suggestion-section-label">
              {section.label}
            </div>
          ) : null}
          {section.items.map((item, localIndex) => renderRow(item, start + localIndex))}
        </div>
      )
    })
  } else {
    content = flatItems.map((item, index) => renderRow(item, index))
  }

  return (
    <div
      id={id}
      className={`suggestion-list suggestion-list-${variant}`}
      role="listbox"
      aria-label={labelledBy ? undefined : t('Suggestions')}
      aria-labelledby={labelledBy}
    >
      {content}
    </div>
  )
}
