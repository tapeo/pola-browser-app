import { useEffect, useRef } from 'react'
import { invoke, useUiEvents } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import type { UiEvent, ViewState } from '@/shared/common/types'
import { Icon } from '@/shared/renderer/ui/Icon'
import { IconButton } from '@/shared/renderer/ui/components'

interface Props {
  view: ViewState
}

export function FindBar({ view }: Props) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const find = view.find

  useUiEvents((event: UiEvent) => {
    if (event.type === 'focus-find') {
      inputRef.current?.focus()
      inputRef.current?.select()
    }
  })

  useEffect(() => {
    if (find.open) {
      inputRef.current?.focus()
      inputRef.current?.select()
    }
  }, [find.open])

  if (!find.open) {
    return null
  }

  let counter = ''
  if (find.query.length > 0 && find.matches > 0) {
    counter = `${find.activeMatch}/${find.matches}`
  } else if (find.query.length > 0) {
    counter = '0/0'
  }

  return (
    <div className="find-bar" data-part="find-bar">
      <div className="find-field">
        <span className="find-icon">
          <Icon name="search" size={14} />
        </span>
        <input
          ref={inputRef}
          className="find-input"
          aria-label={t('Find in page')}
          placeholder={t('Find in page')}
          value={find.query}
          onChange={(event) => {
            void invoke('find.setQuery', { query: event.target.value })
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault()
              void invoke('find.close')
            } else if (event.key === 'Enter') {
              event.preventDefault()
              if (event.shiftKey) {
                void invoke('find.prev')
              } else {
                void invoke('find.next')
              }
            }
          }}
        />
      </div>
      <span className="find-counter">{counter}</span>
      <IconButton small icon="chevronUp" label={t('Previous match')} onClick={() => void invoke('find.prev')} />
      <IconButton small icon="chevronDown" label={t('Next match')} onClick={() => void invoke('find.next')} />
      <IconButton small icon="close" label={t('Close find bar')} onClick={() => void invoke('find.close')} />
    </div>
  )
}
