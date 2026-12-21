import { useEffect, useRef } from 'react'
import type { ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { Button } from '@/shared/renderer/ui/components'

interface Props {
  view: ViewState
}

export function WebAuthnAccountChooser({ view }: Props) {
  const prompt = view.webauthn?.prompt ?? null
  const promptId = prompt?.id ?? null
  const firstRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (promptId) {
      firstRef.current?.focus()
    }
  }, [promptId])

  useEffect(() => {
    if (!promptId) {
      return
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        void invoke('webauthn.cancelAccount', { promptId })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [promptId])

  if (!prompt) {
    return null
  }

  return (
    <div className="webauthn-sheet">
      <div className="webauthn-card" role="dialog" aria-modal="true" aria-labelledby="webauthn-title">
        <div className="webauthn-header">
          <div id="webauthn-title" className="webauthn-title">
            {t('Choose an account')}
          </div>
          <div className="webauthn-subtitle">{prompt.relyingPartyId}</div>
        </div>
        <div className="webauthn-accounts">
          {prompt.accounts.map((account, index) => (
            <button
              key={account.credentialId}
              ref={index === 0 ? firstRef : undefined}
              type="button"
              className="webauthn-account"
              onClick={() => void invoke('webauthn.selectAccount', { promptId: prompt.id, credentialId: account.credentialId })}
            >
              <span className="webauthn-account-label">{account.displayName || account.name || t('Passkey on this Mac')}</span>
              {account.displayName && account.name ? <span className="webauthn-account-detail">{account.name}</span> : null}
            </button>
          ))}
        </div>
        <div className="webauthn-actions">
          <Button variant="plain" small onClick={() => void invoke('webauthn.cancelAccount', { promptId: prompt.id })}>
            {t('Cancel')}
          </Button>
        </div>
      </div>
    </div>
  )
}
