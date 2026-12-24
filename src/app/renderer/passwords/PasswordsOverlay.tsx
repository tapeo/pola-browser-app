import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { PasswordsOverlayView } from '@/shared/common/types'
import { invoke, usePolaView } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { useThemeStyles } from '@/shared/renderer/useThemeStyles'
import { Button, TextField } from '@/shared/renderer/ui/components'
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
          let iconName: 'user' | 'key' = 'user'
          if (item.kind === 'generate') {
            iconName = 'key'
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
  const identity = `${prompt.variant}:${prompt.site}:${prompt.username}`
  const identityRef = useRef(identity)
  useEffect(() => {
    if (identityRef.current !== identity) {
      identityRef.current = identity
      setUsername(prompt.username)
    }
  }, [identity, prompt.username])
  let title = t('Save the password?')
  if (prompt.variant === 'update') {
    title = t('Update the password?')
  }
  const save = (): void => {
    void invoke('passwords.promptSave', { username })
  }
  return (
    <div
      className="password-overlay ui-overlay-fade"
      style={overlayStyle()}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          void invoke('passwords.promptDismiss')
        }
      }}
    >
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
              void invoke('passwords.promptDismiss')
            }
          }}
        />
        <div className="password-prompt-actions">
          <Button small variant="plain" onClick={() => void invoke('passwords.promptNever')}>
            {t('Never for this site')}
          </Button>
          <div className="password-prompt-buttons">
            <Button small onClick={() => void invoke('passwords.promptDismiss')}>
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
  if (overlay) {
    overlayKind = overlay.kind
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
        void invoke('passwords.promptDismiss')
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
  return <PromptOverlay overlay={overlay} />
}
