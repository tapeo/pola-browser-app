import { useState, type ReactNode } from 'react'
import { translate, type Locale } from '@/shared/common/i18n'
import { currentLocale, t } from '@/shared/renderer/i18n'
import { invokeOrThrow } from '@/shared/renderer/pola'
import { currentRendererPlatform } from '@/shared/renderer/platform'
import { Button, FormGroup, FormRow, Switch, TextField } from '@/shared/renderer/ui/components'
import { syncTextsFor, type SyncTexts } from '../shared/texts'
import { useCloudSync } from './useCloudSync'

function formatLastSync(timestamp: number | null, texts: SyncTexts, locale = currentLocale()): string {
  if (timestamp === null) {
    return texts.neverSynced
  }
  const diff = Date.now() - timestamp
  if (diff < 60000) {
    return translate(locale, 'just now')
  }
  if (diff < 3600000) {
    const minutes = Math.floor(diff / 60000)
    if (minutes === 1) {
      return translate(locale, '{count} minute ago', { count: minutes })
    }
    return translate(locale, '{count} minutes ago', { count: minutes })
  }
  if (diff < 86400000) {
    const hours = Math.floor(diff / 3600000)
    if (hours === 1) {
      return translate(locale, '{count} hour ago', { count: hours })
    }
    return translate(locale, '{count} hours ago', { count: hours })
  }
  return new Date(timestamp).toLocaleString(locale)
}

function run(command: string, args?: unknown): void {
  void invokeOrThrow(command, args).catch(() => undefined)
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message
  }
  return String(error)
}

function PassphraseSetupForm({
  texts,
  working,
  onWorking,
  onError
}: {
  texts: SyncTexts
  working: boolean
  onWorking: (next: boolean) => void
  onError: (next: string | null) => void
}) {
  const [passphrase, setPassphrase] = useState('')
  const [confirmation, setConfirmation] = useState('')

  const submit = async () => {
    if (working) {
      return
    }
    onWorking(true)
    onError(null)
    try {
      await invokeOrThrow('sync.setPassphrase', { passphrase, confirmation })
      setPassphrase('')
      setConfirmation('')
    } catch (caught) {
      onError(errorMessage(caught))
    } finally {
      onWorking(false)
    }
  }

  return (
    <>
      <FormRow label={texts.passphraseLabel}>
        <TextField
          wide
          type="password"
          autoComplete="new-password"
          aria-label={texts.passphraseLabel}
          data-testid="sync-passphrase"
          value={passphrase}
          disabled={working}
          onChange={(event) => setPassphrase(event.target.value)}
        />
      </FormRow>
      <FormRow label={texts.passphraseConfirmLabel}>
        <TextField
          wide
          type="password"
          autoComplete="new-password"
          aria-label={texts.passphraseConfirmLabel}
          data-testid="sync-passphrase-confirm"
          value={confirmation}
          disabled={working}
          onChange={(event) => setConfirmation(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              void submit()
            }
          }}
        />
        <Button variant="primary" disabled={working} onClick={() => void submit()}>
          {texts.passphraseSet}
        </Button>
      </FormRow>
    </>
  )
}

function PassphraseChangeForm({
  texts,
  working,
  onWorking,
  onError,
  onDone
}: {
  texts: SyncTexts
  working: boolean
  onWorking: (next: boolean) => void
  onError: (next: string | null) => void
  onDone: () => void
}) {
  const [passphrase, setPassphrase] = useState('')
  const [confirmation, setConfirmation] = useState('')

  const submit = async () => {
    if (working) {
      return
    }
    onWorking(true)
    onError(null)
    try {
      await invokeOrThrow('sync.changePassphrase', { passphrase, confirmation })
      setPassphrase('')
      setConfirmation('')
      onDone()
    } catch (caught) {
      onError(errorMessage(caught))
    } finally {
      onWorking(false)
    }
  }

  return (
    <>
      <FormRow label={texts.passphraseNewLabel}>
        <TextField
          wide
          type="password"
          autoComplete="new-password"
          aria-label={texts.passphraseNewLabel}
          data-testid="sync-passphrase-new"
          value={passphrase}
          disabled={working}
          onChange={(event) => setPassphrase(event.target.value)}
        />
      </FormRow>
      <FormRow label={texts.passphraseNewConfirmLabel}>
        <TextField
          wide
          type="password"
          autoComplete="new-password"
          aria-label={texts.passphraseNewConfirmLabel}
          data-testid="sync-passphrase-new-confirm"
          value={confirmation}
          disabled={working}
          onChange={(event) => setConfirmation(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              void submit()
            }
          }}
        />
        <Button variant="primary" disabled={working} onClick={() => void submit()}>
          {texts.passphraseChange}
        </Button>
      </FormRow>
    </>
  )
}

function AccountRow({
  texts,
  signedIn,
  account,
  configured,
  syncing
}: {
  texts: SyncTexts
  signedIn: boolean
  account: { name: string; email: string } | null
  configured: boolean
  syncing: boolean
}) {
  if (signedIn && account) {
    let accountName = account.name
    if (!accountName) {
      accountName = t('Google Account')
    }
    return (
      <FormRow label={accountName} sub={account.email}>
        <Button small disabled={syncing} onClick={() => run('sync.signOut')}>
          {texts.signOut}
        </Button>
      </FormRow>
    )
  }
  return (
    <FormRow label={texts.signIn}>
      <Button small variant="primary" disabled={!configured} onClick={() => run('sync.signIn')}>
        {texts.signIn}
      </Button>
    </FormRow>
  )
}

function SignedInRows({
  texts,
  locale,
  syncing,
  lastSyncAt,
  lastSyncDeviceName
}: {
  texts: SyncTexts
  locale: Locale
  syncing: boolean
  lastSyncAt: number | null
  lastSyncDeviceName: string | null
}) {
  let lastSyncSub: string | undefined = undefined
  if (lastSyncAt !== null && lastSyncDeviceName) {
    lastSyncSub = t('from {device}', { device: lastSyncDeviceName })
  }
  let syncLabel = texts.syncNow
  if (syncing) {
    syncLabel = texts.syncing
  }
  return (
    <>
      <FormRow label={`${texts.lastSyncPrefix} ${formatLastSync(lastSyncAt, texts, locale)}`} sub={lastSyncSub} />
      <FormRow label={texts.syncNow}>
        <Button variant="primary" disabled={syncing} onClick={() => run('sync.now')}>
          {syncLabel}
        </Button>
        <Button disabled={syncing} onClick={() => run('sync.upload')}>
          {texts.upload}
        </Button>
        <Button disabled={syncing} onClick={() => run('sync.download')}>
          {texts.download}
        </Button>
      </FormRow>
    </>
  )
}

export function CloudSyncSection() {
  const locale = currentLocale()
  const texts = syncTextsFor(currentRendererPlatform(), locale)
  const sync = useCloudSync()
  const [changingPassphrase, setChangingPassphrase] = useState(false)
  const [working, setWorking] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  if (!sync) {
    return (
      <div className="settings-section">
        <h2>{texts.title}</h2>
      </div>
    )
  }
  const syncing = sync.status === 'syncing'
  let enableDisabled = !sync.signedIn || syncing
  if (!sync.enabled && !sync.encryptionReady) {
    enableDisabled = true
  }
  let visibleFormError: string | null = null
  if (formError && formError !== sync.errorMessage) {
    visibleFormError = formError
  }
  let passphraseSub = texts.passphraseMissingHint
  if (sync.encryptionReady) {
    passphraseSub = texts.passphraseReadyHint
  }
  let enabledSub = t('Cloud sync is disabled')
  if (sync.enabled) {
    enabledSub = t('Cloud sync is enabled')
  }
  let passphraseActions: ReactNode = null
  if (sync.encryptionReady) {
    passphraseActions = (
      <>
        <Button small disabled={syncing || working} onClick={() => setChangingPassphrase(!changingPassphrase)}>
          {texts.passphraseChange}
        </Button>
        <Button
          small
          disabled={syncing || working}
          onClick={() => {
            setChangingPassphrase(false)
            setFormError(null)
            run('sync.forgetPassphrase')
          }}
        >
          {texts.passphraseForget}
        </Button>
      </>
    )
  }
  let passphraseForm: ReactNode = null
  if (!sync.encryptionReady) {
    passphraseForm = <PassphraseSetupForm texts={texts} working={working} onWorking={setWorking} onError={setFormError} />
  } else if (changingPassphrase) {
    passphraseForm = (
      <PassphraseChangeForm
        texts={texts}
        working={working}
        onWorking={setWorking}
        onError={setFormError}
        onDone={() => setChangingPassphrase(false)}
      />
    )
  }
  let signedInRows: ReactNode = null
  if (sync.signedIn) {
    signedInRows = (
      <SignedInRows
        texts={texts}
        locale={locale}
        syncing={syncing}
        lastSyncAt={sync.lastSyncAt}
        lastSyncDeviceName={sync.lastSyncDeviceName}
      />
    )
  }
  return (
    <div className="settings-section">
      <h2>{texts.title}</h2>
      <p className="settings-hint">{texts.hint}</p>
      {!sync.secureStorage ? (
        <div className="settings-warning" data-testid="sync-insecure-storage">
          {texts.insecureStorageHint}
        </div>
      ) : null}
      {!sync.configured && !sync.signedIn ? (
        <div className="settings-hint" data-testid="sync-not-configured">
          {texts.notConfigured}
        </div>
      ) : null}
      {sync.status === 'conflict' ? <div className="settings-error">{texts.conflictBanner}</div> : null}
      {sync.legacyRemote ? <div className="settings-warning">{texts.legacyBanner}</div> : null}
      {sync.errorMessage ? <div className="settings-error">{sync.errorMessage}</div> : null}
      {visibleFormError ? <div className="settings-error">{visibleFormError}</div> : null}
      {sync.pendingRestart ? <div className="settings-ok">{texts.restartBanner}</div> : null}
      <FormGroup>
        <FormRow label={texts.passphraseTitle} sub={passphraseSub}>
          {passphraseActions}
        </FormRow>
        {passphraseForm}
      </FormGroup>
      <FormGroup>
        <AccountRow
          texts={texts}
          signedIn={sync.signedIn}
          account={sync.account}
          configured={sync.configured}
          syncing={syncing}
        />
        <FormRow label={texts.enable} sub={enabledSub}>
          <Switch
            label={texts.enable}
            checked={sync.enabled}
            disabled={enableDisabled}
            onChange={(next) => run('sync.setEnabled', { enabled: next })}
          />
        </FormRow>
        {signedInRows}
      </FormGroup>
    </div>
  )
}
