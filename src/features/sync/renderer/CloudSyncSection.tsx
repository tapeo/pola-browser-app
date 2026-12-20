import { invokeOrThrow } from '@/shared/renderer/pola'
import { Button, FormGroup, FormRow, Switch } from '@/shared/renderer/ui/components'
import { SYNC_TEXTS } from '../shared/texts'
import { useCloudSync } from './useCloudSync'

function formatLastSync(timestamp: number | null): string {
  if (timestamp === null) {
    return SYNC_TEXTS.neverSynced
  }
  const diff = Date.now() - timestamp
  if (diff < 60000) {
    return 'just now'
  }
  if (diff < 3600000) {
    const minutes = Math.floor(diff / 60000)
    return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`
  }
  if (diff < 86400000) {
    const hours = Math.floor(diff / 3600000)
    return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`
  }
  return new Date(timestamp).toLocaleString()
}

function run(command: string, args?: unknown): void {
  void invokeOrThrow(command, args).catch(() => undefined)
}

export function CloudSyncSection() {
  const sync = useCloudSync()
  if (!sync) {
    return (
      <div className="settings-section">
        <h2>{SYNC_TEXTS.title}</h2>
      </div>
    )
  }
  const syncing = sync.status === 'syncing'
  return (
    <div className="settings-section">
      <h2>{SYNC_TEXTS.title}</h2>
      <p className="settings-hint">{SYNC_TEXTS.hint}</p>
      {!sync.configured && !sync.signedIn ? (
        <div className="settings-hint" data-testid="sync-not-configured">
          {SYNC_TEXTS.notConfigured}
        </div>
      ) : null}
      {sync.status === 'conflict' ? <div className="settings-error">{SYNC_TEXTS.conflictBanner}</div> : null}
      {sync.errorMessage ? <div className="settings-error">{sync.errorMessage}</div> : null}
      {sync.pendingRestart ? <div className="settings-ok">{SYNC_TEXTS.restartBanner}</div> : null}
      <FormGroup>
        {sync.signedIn && sync.account ? (
          <FormRow label={sync.account.name || 'Google Account'} sub={sync.account.email}>
            <Button small disabled={syncing} onClick={() => run('sync.signOut')}>
              {SYNC_TEXTS.signOut}
            </Button>
          </FormRow>
        ) : (
          <FormRow label={SYNC_TEXTS.signIn}>
            <Button
              small
              variant="primary"
              disabled={!sync.configured}
              onClick={() => run('sync.signIn')}
            >
              {SYNC_TEXTS.signIn}
            </Button>
          </FormRow>
        )}
        <FormRow
          label={SYNC_TEXTS.enable}
          sub={sync.enabled ? 'Cloud sync is enabled' : 'Cloud sync is disabled'}
        >
          <Switch
            label={SYNC_TEXTS.enable}
            checked={sync.enabled}
            disabled={!sync.signedIn || syncing}
            onChange={(next) => run('sync.setEnabled', { enabled: next })}
          />
        </FormRow>
        {sync.signedIn ? (
          <>
            <FormRow
              label={`${SYNC_TEXTS.lastSyncPrefix} ${formatLastSync(sync.lastSyncAt)}`}
              sub={sync.lastSyncAt !== null && sync.lastSyncDeviceName ? `from ${sync.lastSyncDeviceName}` : undefined}
            />
            <FormRow label={SYNC_TEXTS.syncNow}>
              <Button
                variant="primary"
                disabled={syncing}
                onClick={() => run('sync.now')}
              >
                {syncing ? SYNC_TEXTS.syncing : SYNC_TEXTS.syncNow}
              </Button>
              <Button disabled={syncing} onClick={() => run('sync.upload')}>
                {SYNC_TEXTS.upload}
              </Button>
              <Button disabled={syncing} onClick={() => run('sync.download')}>
                {SYNC_TEXTS.download}
              </Button>
            </FormRow>
          </>
        ) : null}
      </FormGroup>
    </div>
  )
}
