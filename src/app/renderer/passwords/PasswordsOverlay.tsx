import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import type { PasswordsOverlayView } from '@/shared/common/types'
import { invoke, invokeOrThrow, usePolaView } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { useThemeStyles } from '@/shared/renderer/useThemeStyles'
import { Button, IconButton, TextField } from '@/shared/renderer/ui/components'
import { Icon } from '@/shared/renderer/ui/Icon'
import {
  MENU_PADDING,
  MENU_ROW_HEIGHT,
  OVERLAY_SHADOW_INSET,
  overlayFramePadding
} from '@/features/passwords/shared/bounds'

function overlayStyle(): CSSProperties {
  return {
    padding: overlayFramePadding(),
    '--overlay-fade': `${OVERLAY_SHADOW_INSET.top}px`
  } as CSSProperties
}

function MenuOverlay({ overlay }: { overlay: Extract<PasswordsOverlayView, { kind: 'menu' }> }) {
  return (
    <div
      className="password-overlay ui-overlay-fade"
      style={overlayStyle()}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          void invoke('passwords.uiClose')
        }
      }}
    >
      <div className="password-menu" style={{ padding: MENU_PADDING }}>
        {overlay.menu.items.map((item, index) => {
          let className = 'password-menu-row'
          if (index === overlay.menu.selected) {
            className += ' selected'
          }
          if (item.kind === 'search') {
            className += ' password-menu-row-search'
          }
          let iconName: 'user' | 'key' | 'search' = 'user'
          if (item.kind === 'generate') {
            iconName = 'key'
          }
          if (item.kind === 'search') {
            iconName = 'search'
          }
          return (
            <button
              key={item.id}
              type="button"
              className={className}
              style={{ height: MENU_ROW_HEIGHT }}
              data-part="password-menu-row"
              onMouseDown={(event) => {
                event.preventDefault()
              }}
              onClick={() => {
                void invoke('passwords.uiPick', { index })
              }}
            >
              <span className="password-menu-row-icon" aria-hidden="true">
                <Icon name={iconName} size={14} />
              </span>
              <span className="password-menu-row-label">{item.label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function messageOf(error: unknown): string {
  if (error instanceof Error) {
    return error.message
  }
  return String(error)
}

function PanelOverlay({ overlay }: { overlay: Extract<PasswordsOverlayView, { kind: 'panel' }> }) {
  const panel = overlay.panel
  const [query, setQuery] = useState('')
  const [revealedId, setRevealedId] = useState<string | null>(null)
  const [revealedPassword, setRevealedPassword] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!notice) {
      return
    }
    const timer = setTimeout(() => setNotice(''), 1800)
    return () => clearTimeout(timer)
  }, [notice])

  const run = async (action: () => Promise<void>): Promise<void> => {
    setError('')
    try {
      await action()
    } catch (caught) {
      setError(messageOf(caught))
    }
  }

  const toggleReveal = (id: string): void => {
    if (revealedId === id) {
      setRevealedId(null)
      setRevealedPassword('')
      return
    }
    void run(async () => {
      const password = (await invokeOrThrow('passwords.reveal', { id })) as string
      setRevealedId(id)
      setRevealedPassword(password)
    })
  }

  const copyEntry = (id: string): void => {
    void run(async () => {
      await invokeOrThrow('passwords.copy', { id })
      setNotice(t('Copied'))
    })
  }

  const normalizedQuery = query.trim().toLowerCase()
  let visibleEntries = panel.entries.filter((entry) => entry.siteMatch)
  if (normalizedQuery) {
    visibleEntries = panel.entries.filter((entry) => {
      if (entry.site.toLowerCase().includes(normalizedQuery)) {
        return true
      }
      return entry.username.toLowerCase().includes(normalizedQuery)
    })
  }

  let emptyLabel = t('No accounts for this site yet.')
  if (normalizedQuery) {
    emptyLabel = t('No matching passwords.')
  }

  const rows = visibleEntries.map((entry) => {
    let usernameLabel = entry.username
    if (!usernameLabel) {
      usernameLabel = t('No username')
    }
    let revealLabel = t('Show password')
    let revealIcon: 'show' | 'hide' = 'show'
    if (revealedId === entry.id) {
      revealLabel = t('Hide password')
      revealIcon = 'hide'
    }
    return (
      <div className="password-panel-row" key={entry.id} data-part="password-panel-row">
        <div className="password-panel-row-text">
          <span className="password-panel-row-username">{usernameLabel}</span>
          {entry.siteMatch ? null : <span className="password-panel-row-site">{entry.site}</span>}
          {revealedId === entry.id ? (
            <span className="password-panel-row-secret">{revealedPassword}</span>
          ) : null}
        </div>
        <div className="password-panel-row-actions">
          {entry.fillable ? (
            <Button small variant="primary" onClick={() => void invoke('passwords.panelFill', { id: entry.id })}>
              {t('Fill')}
            </Button>
          ) : null}
          <IconButton
            small
            icon={revealIcon}
            label={revealLabel}
            active={revealedId === entry.id}
            onClick={() => toggleReveal(entry.id)}
          />
          <IconButton
            small
            icon="copy"
            label={t('Copy password')}
            onClick={() => copyEntry(entry.id)}
          />
        </div>
      </div>
    )
  })

  return (
    <div
      className="password-overlay ui-overlay-fade"
      style={overlayStyle()}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          void invoke('passwords.panelClose')
        }
      }}
    >
      <div className="password-panel">
        <div className="password-panel-header">
          <span className="password-panel-search-icon" aria-hidden="true">
            <Icon name="search" size={14} />
          </span>
          <TextField
            className="password-panel-input"
            autoFocus
            aria-label={t('Search all passwords…')}
            placeholder={t('Search in all passwords')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <div className="password-panel-site">{t('For {site}', { site: panel.site })}</div>
        {error ? <div className="password-panel-error">{error}</div> : null}
        {notice ? <div className="password-panel-notice">{notice}</div> : null}
        <div className="password-panel-list">
          {visibleEntries.length > 0 ? rows : <div className="password-panel-empty">{emptyLabel}</div>}
        </div>
        <div className="password-panel-footer">
          <Button small variant="plain" onClick={() => void invoke('passwords.panelAdd')}>
            {t('Add')}
          </Button>
          <Button small variant="plain" onClick={() => void invoke('passwords.panelManage')}>
            {t('Manage all')}
          </Button>
        </div>
      </div>
    </div>
  )
}

function siteBadge(site: string): string {
  const trimmed = site.trim()
  if (!trimmed) {
    return '?'
  }
  return trimmed.slice(0, 1).toUpperCase()
}

function PromptOverlay({ overlay }: { overlay: Extract<PasswordsOverlayView, { kind: 'prompt' }> }) {
  const prompt = overlay.prompt
  const [username, setUsername] = useState(prompt.username)
  let title = t('Save the password?')
  if (prompt.variant === 'update') {
    title = t('Update the password?')
  }
  const save = (): void => {
    void invoke('passwords.promptSave', { username, id: prompt.id })
  }
  const dismiss = (): void => {
    void invoke('passwords.promptDismiss', { id: prompt.id })
  }
  return (
    <div className="password-overlay ui-overlay-fade" style={overlayStyle()}>
      <div className="password-prompt">
        <div className="password-prompt-header">
          <span className="password-prompt-badge" aria-hidden="true">
            {siteBadge(prompt.site)}
          </span>
          <div className="password-prompt-heading">
            <div className="password-prompt-title">{title}</div>
            <div className="password-prompt-site">{prompt.site}</div>
          </div>
        </div>
        <TextField
          className="password-prompt-input"
          aria-label={t('Username')}
          placeholder={t('Username')}
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              save()
            }
            if (event.key === 'Escape') {
              event.preventDefault()
              dismiss()
            }
          }}
        />
        <div className="password-prompt-actions">
          <Button small variant="plain" onClick={() => void invoke('passwords.promptNever', { id: prompt.id })}>
            {t('Never for this site')}
          </Button>
          <div className="password-prompt-buttons">
            <Button small onClick={dismiss}>
              {t('Not now')}
            </Button>
            <Button small variant="primary" onClick={save}>
              {t('Save')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

export function PasswordsOverlay() {
  const view = usePolaView()
  useThemeStyles(view)
  const overlay = view?.passwordsOverlay ?? null
  let overlayKind: string | null = null
  let promptId: number | undefined
  if (overlay) {
    overlayKind = overlay.kind
  }
  if (overlay?.kind === 'prompt') {
    promptId = overlay.prompt.id
  }
  useEffect(() => {
    if (overlayKind !== 'menu') {
      return
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        void invoke('passwords.uiMove', { delta: 1 })
        return
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault()
        void invoke('passwords.uiMove', { delta: -1 })
        return
      }
      if (event.key === 'Enter') {
        event.preventDefault()
        void invoke('passwords.uiPick', { keyboard: true })
        return
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        void invoke('passwords.uiClose')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [overlayKind])
  useEffect(() => {
    if (overlayKind !== 'prompt') {
      return
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        void invoke('passwords.promptDismiss', { id: promptId })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [overlayKind, promptId])
  useEffect(() => {
    if (overlayKind !== 'panel') {
      return
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        void invoke('passwords.panelClose')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [overlayKind])
  if (!view || !overlay) {
    return null
  }
  if (overlay.kind === 'menu') {
    return <MenuOverlay overlay={overlay} />
  }
  if (overlay.kind === 'panel') {
    return <PanelOverlay overlay={overlay} />
  }
  return <PromptOverlay key={overlay.prompt.id} overlay={overlay} />
}
