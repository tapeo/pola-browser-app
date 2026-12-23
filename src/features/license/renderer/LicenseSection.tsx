import { useState } from 'react'
import type { LicenseView } from '@/shared/common/types'
import { invokeOrThrow } from '@/shared/renderer/pola'
import { currentLocale, t } from '@/shared/renderer/i18n'
import { currentPlatformCopy } from '@/shared/renderer/platform'
import { Button, FormGroup, FormRow, TextField } from '@/shared/renderer/ui/components'
import { useLicense } from './useLicense'

function capitalize(value: string): string {
  if (!value) {
    return value
  }
  return value[0].toUpperCase() + value.slice(1)
}

function formatTimestamp(timestamp: number | null, locale = currentLocale()): string {
  if (timestamp === null) {
    return t('Never')
  }
  return new Date(timestamp).toLocaleString(locale)
}

function formatDate(timestamp: number | null, locale = currentLocale()): string {
  if (timestamp === null) {
    return ''
  }
  return new Date(timestamp).toLocaleDateString(locale)
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function KeyForm({
  license,
  working,
  onWorking,
  error,
  onError
}: {
  license: LicenseView
  working: boolean
  onWorking: (next: boolean) => void
  error: string | null
  onError: (next: string | null) => void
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
      {error ? (
        <div className="settings-error" data-testid="license-error">
          {error}
        </div>
      ) : null}
      <FormGroup>
        <FormRow label={t('License key')} sub={t('Paste the key from your purchase email')}>
          <TextField
            wide
            placeholder="XXXX-XXXX-XXXX-XXXX"
            aria-label={t('License key')}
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
            {t('Activate')}
          </Button>
          <Button disabled={working} onClick={() => void buy()}>
            {t('Buy a license')}
          </Button>
        </FormRow>
      </FormGroup>
      <p className="settings-hint">
        {t('Each key works on one computer at a time. Pola checks the key at launch and once a day, and keeps working offline for up to {days} days from the last check.', { days: license.offlineDays })}
      </p>
    </>
  )
}

function TrialBanner({ license }: { license: LicenseView }) {
  if (license.status === 'trial') {
    return (
      <div className="settings-ok" data-testid="license-trial">
        {license.trialDaysLeft === 1
          ? t('Free trial · {days} day left · ends {date}', { days: license.trialDaysLeft ?? 0, date: formatDate(license.trialEndsAt) })
          : t('Free trial · {days} days left · ends {date}', { days: license.trialDaysLeft ?? 0, date: formatDate(license.trialEndsAt) })}
      </div>
    )
  }
  return (
    <div className="settings-warning" data-testid="license-trial-expired">
      {t('Your free trial has ended. Pola keeps working, but please buy a license to support development.')}
    </div>
  )
}

export function LicenseSection() {
  const license = useLicense()
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!license) {
    return (
      <div className="settings-section">
        <h2>{t('License')}</h2>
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

  const trialState = license.status === 'trial' || license.status === 'trial_expired'
  const deviceNoun = currentPlatformCopy().deviceNoun
  const deviceTitle = capitalize(deviceNoun)

  return (
    <div className="settings-section">
      <h2>{t('License')}</h2>
      <p className="settings-hint">
        {t('Pola is paid software sold through Dodo Payments. The license key activates {device}; your data stays on {device}.', { device: deviceNoun })}
      </p>
      {trialState ? (
        <>
          <TrialBanner license={license} />
          <KeyForm
            license={license}
            working={working}
            onWorking={setWorking}
            error={error}
            onError={setError}
          />
        </>
      ) : null}
      {license.status === 'not_activated' ? (
        <KeyForm
          license={license}
          working={working}
          onWorking={setWorking}
          error={error}
          onError={setError}
        />
      ) : null}
      {license.status === 'revoked' ? (
        <>
          <div className="settings-error" data-testid="license-revoked">
            {t('This license is no longer valid. The key may have been refunded or deactivated. Enter a valid key to keep using Pola.')}
          </div>
          <KeyForm
            license={license}
            working={working}
            onWorking={setWorking}
            error={error}
            onError={setError}
          />
        </>
      ) : null}
      {license.status === 'needs_connection' || license.status === 'active' ? (
        <>
          {license.status === 'needs_connection' ? (
            <div className="settings-error" data-testid="license-needs-connection">
              {t('Pola has not reached the license server for more than {days} days. Connect to the internet and try again.', { days: license.offlineDays })}
            </div>
          ) : null}
          {error ? (
            <div className="settings-error" data-testid="license-error">
              {error}
            </div>
          ) : null}
          <FormGroup>
            <FormRow
              label={license.status === 'active' ? t('Active') : t('Connection needed')}
              sub={license.status === 'active' ? t('License verified') : t('Verify the license again')}
            />
            <FormRow label={t('Key')} sub={t('Masked for privacy')}>
              <span className="settings-row-value">•••• {license.keyTail ?? '????'}</span>
            </FormRow>
            {license.email ? <FormRow label={t('Bought by')} sub={license.email} /> : null}
            <FormRow label={deviceTitle} sub={license.deviceName} />
            <FormRow label={t('Last verified')} sub={formatTimestamp(license.verifiedAt)} />
            <FormRow label={t('License actions')}>
              <Button variant="primary" disabled={working} onClick={() => void run('license.verify')}>
                {license.status === 'needs_connection' ? t('Try again') : t('Verify now')}
              </Button>
              <Button disabled={working} onClick={() => void run('license.deactivate')}>
                {t('Deactivate {device}', { device: deviceNoun })}
              </Button>
              <Button disabled={working} onClick={() => void buy()}>
                {t('Buy a license')}
              </Button>
            </FormRow>
          </FormGroup>
          <p className="settings-hint">
            {t('Pola checks the key at launch and once a day. Without a connection it keeps working for up to {days} days from the last check.', { days: license.offlineDays })}
          </p>
          <p className="settings-hint">{t('To move the license to another computer, deactivate it here first.')}</p>
        </>
      ) : null}
    </div>
  )
}
