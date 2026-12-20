import { useState } from 'react'
import type { LicenseView } from '@/shared/common/types'
import { invokeOrThrow } from '@/shared/renderer/pola'
import { Button, FormGroup, FormRow, TextField } from '@/shared/renderer/ui/components'
import { useLicense } from './useLicense'

function formatTimestamp(timestamp: number | null): string {
  if (timestamp === null) {
    return 'Never'
  }
  return new Date(timestamp).toLocaleString()
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function KeyForm({
  license,
  working,
  onWorking,
  error,
  onError,
  showBuy
}: {
  license: LicenseView
  working: boolean
  onWorking: (next: boolean) => void
  error: string | null
  onError: (next: string | null) => void
  showBuy: boolean
}) {
  const [key, setKey] = useState('')

  const activate = async () => {
    if (!key.trim() || working) {
      return
    }
    onWorking(true)
    onError(null)
    try {
      await invokeOrThrow('license.activate', { key })
      setKey('')
    } catch (caught) {
      onError(errorMessage(caught))
    } finally {
      onWorking(false)
    }
  }

  const buy = async () => {
    onError(null)
    try {
      await invokeOrThrow('license.openPurchase')
    } catch (caught) {
      onError(errorMessage(caught))
    }
  }

  return (
    <>
      {error ? <div className="settings-error" data-testid="license-error">{error}</div> : null}
      <FormGroup>
        <FormRow label="License key" sub="Paste the key from your purchase email">
          <TextField
            wide
            placeholder="XXXX-XXXX-XXXX-XXXX"
            aria-label="License key"
            value={key}
            disabled={working}
            onChange={(event) => setKey(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                void activate()
              }
            }}
          />
          <Button variant="primary" disabled={!key.trim() || working} onClick={() => void activate()}>
            Activate
          </Button>
          {showBuy ? (
            <Button disabled={working} onClick={() => void buy()}>
              Buy a license
            </Button>
          ) : null}
        </FormRow>
      </FormGroup>
      <p className="settings-hint">
        This Mac takes one activation of the key. Pola checks the key at launch and once a day, and keeps working
        offline for up to {license.offlineDays} days from the last check.
      </p>
    </>
  )
}

export function LicenseSection() {
  const license = useLicense()
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!license) {
    return (
      <div className="settings-section">
        <h2>License</h2>
      </div>
    )
  }

  const run = async (command: string) => {
    setWorking(true)
    setError(null)
    try {
      await invokeOrThrow(command)
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setWorking(false)
    }
  }

  const buy = async () => {
    setError(null)
    try {
      await invokeOrThrow('license.openPurchase')
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  return (
    <div className="settings-section">
      <h2>License</h2>
      <p className="settings-hint">
        Pola is paid software sold through Dodo Payments. The license key activates this Mac; your data stays on this
        Mac.
      </p>
      {license.status === 'not_activated' ? (
        <KeyForm
          license={license}
          working={working}
          onWorking={setWorking}
          error={error}
          onError={setError}
          showBuy
        />
      ) : null}
      {license.status === 'revoked' ? (
        <>
          <div className="settings-error" data-testid="license-revoked">
            This license is no longer valid. The key may have been refunded or deactivated. Enter a valid key to keep
            using Pola.
          </div>
          <KeyForm
            license={license}
            working={working}
            onWorking={setWorking}
            error={error}
            onError={setError}
            showBuy
          />
        </>
      ) : null}
      {license.status === 'needs_connection' || license.status === 'active' ? (
        <>
          {license.status === 'needs_connection' ? (
            <div className="settings-error" data-testid="license-needs-connection">
              Pola has not reached the license server for more than {license.offlineDays} days. Connect to the internet
              and try again.
            </div>
          ) : null}
          {error ? <div className="settings-error" data-testid="license-error">{error}</div> : null}
          <FormGroup>
            <FormRow
              label={license.status === 'active' ? 'Active' : 'Connection needed'}
              sub={license.status === 'active' ? 'License verified' : 'Verify the license again'}
            />
            <FormRow label="Key" sub="Masked for privacy">
              <span className="settings-row-value">•••• {license.keyTail ?? '????'}</span>
            </FormRow>
            {license.email ? <FormRow label="Bought by" sub={license.email} /> : null}
            <FormRow label="This Mac" sub={license.deviceName} />
            <FormRow label="Last verified" sub={formatTimestamp(license.verifiedAt)} />
            <FormRow label="License actions">
              <Button variant="primary" disabled={working} onClick={() => void run('license.verify')}>
                {license.status === 'needs_connection' ? 'Try again' : 'Verify now'}
              </Button>
              <Button disabled={working} onClick={() => void run('license.deactivate')}>
                Deactivate this Mac
              </Button>
              <Button disabled={working} onClick={() => void buy()}>
                Buy a license
              </Button>
            </FormRow>
          </FormGroup>
          <p className="settings-hint">
            Pola checks the key at launch and once a day. Without a connection it keeps working for up to{' '}
            {license.offlineDays} days from the last check.
          </p>
        </>
      ) : null}
    </div>
  )
}
