import { invokeOrThrow } from '@/shared/renderer/pola'
import { currentLocale, t } from '@/shared/renderer/i18n'
import { currentRendererPlatform } from '@/shared/renderer/platform'
import { translate } from '@/shared/common/i18n'
import { Button, FormGroup, FormRow, Switch } from '@/shared/renderer/ui/components'
import { syncTextsFor } from '../shared/texts'
import { useCloudSync } from './useCloudSync'

function formatLastSync(timestamp: number | null, locale = currentLocale()): string {
  if (timestamp === null) {
    return translate(locale, 'Never synced')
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

export function CloudSyncSection() {
  const texts = syncTextsFor(currentRendererPlatform(), currentLocale())
  const sync = useCloudSync()
  if (!sync) {
    return (
      <div className="settings-section">
        <h2>{texts.title}</h2>
      </div>
    )
  }
  const syncing = sync.status === 'syncing'
  return (
    <div className="settings-section">
      <h2>{texts.title}</h2>
      <p className="settings-hint">{texts.hint}</p>
      {!sync.configured && !sync.signedIn ? (
        <div className="settings-hint" data-testid="sync-not-configured">
          {texts.notConfigured}
        </div>
      ) : null}
      {sync.status === 'conflict' ? <div className="settings-error">{texts.conflictBanner}</div> : null}
      {sync.errorMessage ? <div className="settings-error">{sync.errorMessage}</div> : null}
      {sync.pendingRestart ? <div className="settings-ok">{texts.restartBanner}</div> : null}
      <FormGroup>
        {sync.signedIn && sync.account ? (
          <FormRow label={sync.account.name || t('Google Account')} sub={sync.account.email}>
            <Button small disabled={syncing} onClick={() => run('sync.signOut')}>
              {texts.signOut}
            </Button>
          </FormRow>
        ) : (
          <FormRow label={texts.signIn}>
            <Button
              small
              variant="primary"
              disabled={!sync.configured}
              onClick={() => run('sync.signIn')}
            >
              {texts.signIn}
            </Button>
          </FormRow>
        )}
        <FormRow
          label={texts.enable}
          sub={sync.enabled ? t('Cloud sync is enabled') : t('Cloud sync is disabled')}
        >
          <Switch
            label={texts.enable}
            checked={sync.enabled}
            disabled={!sync.signedIn || syncing}
            onChange={(next) => run('sync.setEnabled', { enabled: next })}
          />
        </FormRow>
        {sync.signedIn ? (
          <>
            <FormRow
              label={`${texts.lastSyncPrefix} ${formatLastSync(sync.lastSyncAt)}`}
              sub={sync.lastSyncAt !== null && sync.lastSyncDeviceName ? t('from {device}', { device: sync.lastSyncDeviceName }) : undefined}
            />
            <FormRow label={texts.syncNow}>
              <Button
                variant="primary"
                disabled={syncing}
                onClick={() => run('sync.now')}
              >
                {syncing ? texts.syncing : texts.syncNow}
              </Button>
              <Button disabled={syncing} onClick={() => run('sync.upload')}>
                {texts.upload}
              </Button>
              <Button disabled={syncing} onClick={() => run('sync.download')}>
                {texts.download}
              </Button>
            </FormRow>
          </>
        ) : null}
      </FormGroup>
    </div>
  )
}
