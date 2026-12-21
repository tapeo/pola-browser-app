import { useState } from 'react'
import type { ReactNode } from 'react'
import type { UpdaterView } from '@/shared/common/types'
import { invokeOrThrow } from '@/shared/renderer/pola'
import { currentLocale, t } from '@/shared/renderer/i18n'
import { currentPlatformCopy, currentRendererPlatform } from '@/shared/renderer/platform'
import { Button, FormGroup, FormRow, ProgressBar, Switch } from '@/shared/renderer/ui/components'
import { useUpdater } from './useUpdater'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function formatTimestamp(timestamp: number | null): string {
  if (timestamp === null) {
    return t('Never')
  }
  return new Date(timestamp).toLocaleString(currentLocale())
}

function capabilityMessage(view: UpdaterView): string | null {
  if (view.capability === 'self_built') {
    return t('Official updates are available in signed builds from polabrowser.com')
  }
  if (view.capability === 'dev_build') {
    return t('Automatic updates are disabled in development builds')
  }
  if (view.capability === 'not_in_applications') {
    return t('Move Pola to the Applications folder to enable automatic updates')
  }
  if (view.capability === 'unsupported') {
    return t('Automatic updates are not available on this platform')
  }
  return null
}

function statusText(view: UpdaterView): { title: string; sub: string | null } {
  const capability = capabilityMessage(view)
  if (capability) {
    return { title: t('Updates'), sub: capability }
  }
  switch (view.status) {
    case 'checking':
      return { title: t('Checking for updates…'), sub: null }
    case 'up_to_date':
      return { title: t("You're up to date"), sub: t('Pola {version} · last checked {time}', { version: view.currentVersion, time: formatTimestamp(view.lastCheckedAt) }) }
    case 'available':
      return {
        title: view.release ? t('Pola {version} is available', { version: view.release.version }) : t('Update available'),
        sub: t('You have Pola {version}', { version: view.currentVersion })
      }
    case 'downloading':
      return {
        title: view.release ? t('Downloading Pola {version}…', { version: view.release.version }) : t('Downloading update…'),
        sub: view.progress === null ? null : `${view.progress}%`
      }
    case 'verifying':
      return { title: t('Verifying update…'), sub: t('Checking the checksum of the downloaded update') }
    case 'installing':
      return { title: t('Preparing update…'), sub: t('Handing the update to {os}', { os: currentPlatformCopy().osName }) }
    case 'ready':
      return {
        title: view.release ? t('Pola {version} is ready', { version: view.release.version }) : t('Update ready'),
        sub: t('Restart Pola to finish installing')
      }
    case 'incompatible_os': {
      const osName = currentPlatformCopy().osName
      const requiredVersion =
        currentRendererPlatform() === 'win32'
          ? (view.release?.minWindows ?? '')
          : (view.release?.minMacOS ?? '')
      return {
        title: view.release && requiredVersion
          ? t('Pola {version} needs {os} {required}', { version: view.release.version, os: osName, required: requiredVersion })
          : t('Update needs a newer {os}', { os: osName }),
        sub: t('Download the latest installer from polabrowser.com instead')
      }
    }
    case 'error':
      return { title: t('Update check failed'), sub: view.errorMessage }
    case 'idle':
    default:
      return { title: t('Updates'), sub: t('Last checked {time}', { time: formatTimestamp(view.lastCheckedAt) }) }
  }
}

export function UpdatesCard(): ReactNode {
  const updater = useUpdater()
  const [error, setError] = useState<string | null>(null)
  const [working, setWorking] = useState(false)

  if (!updater) {
    return null
  }

  const run = async (command: string, args?: unknown): Promise<void> => {
    setWorking(true)
    setError(null)
    try {
      await invokeOrThrow(command, args)
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setWorking(false)
    }
  }

  const ready = updater.capability === 'ready'
  const { title, sub } = statusText(updater)
  const busy = working || updater.status === 'checking'
  const hasRelease = updater.release !== null
  const showNotes =
    hasRelease &&
    (updater.status === 'available' ||
      updater.status === 'downloading' ||
      updater.status === 'verifying' ||
      updater.status === 'installing' ||
      updater.status === 'ready' ||
      updater.status === 'incompatible_os')
  const showProgress =
    updater.status === 'downloading' || updater.status === 'verifying' || updater.status === 'installing'
  const progressPercent = updater.progress ?? 0
  const progressIndeterminate = updater.status !== 'downloading'

  return (
    <>
      {error ? (
        <div className="settings-error" data-testid="updater-error">
          {error}
        </div>
      ) : null}
      <FormGroup>
        <div className="updates-status" data-testid="updater-status" data-status={updater.status} data-capability={updater.capability}>
          <div className="updates-status-title">{title}</div>
          {sub ? <div className="updates-status-sub">{sub}</div> : null}
        </div>
        {showProgress ? (
          <div className="updates-progress">
            <ProgressBar
              percent={progressPercent}
              indeterminate={progressIndeterminate}
              label={t('Update progress')}
            />
          </div>
        ) : null}
        <FormRow label={t('Update actions')}>
          {updater.status === 'ready' ? (
            <Button
              variant="primary"
              data-testid="updater-install"
              disabled={working}
              onClick={() => void run('updater.installAndRestart')}
            >
              {t('Restart to Update')}
            </Button>
          ) : null}
          {updater.status === 'available' ? (
            <Button
              variant="primary"
              data-testid="updater-download"
              disabled={!ready || working}
              onClick={() => void run('updater.download')}
            >
              {t('Download {target}', { target: updater.release?.version ? `Pola ${updater.release.version}` : '' })}
            </Button>
          ) : null}
          {updater.status === 'downloading' ? (
            <Button data-testid="updater-cancel" disabled={working} onClick={() => void run('updater.cancelDownload')}>
              {t('Cancel')}
            </Button>
          ) : null}
          {ready && updater.status !== 'ready' && updater.status !== 'downloading' ? (
            <Button
              variant={updater.status === 'available' ? 'normal' : 'primary'}
              data-testid="updater-check"
              disabled={busy}
              onClick={() => void run('updater.check', { interactive: true })}
            >
              {t('Check for Updates')}
            </Button>
          ) : null}
          {ready && updater.status === 'available' && updater.release ? (
            <Button
              data-testid="updater-skip"
              disabled={working}
              onClick={() => void run('updater.skipVersion', { version: updater.release?.version })}
            >
              {t('Skip this version')}
            </Button>
          ) : null}
          {updater.status === 'incompatible_os' || !ready || updater.status === 'error' ? (
            <Button data-testid="updater-open-download" onClick={() => void run('updater.openDownloadPage')}>
              {t('Download from polabrowser.com')}
            </Button>
          ) : null}
        </FormRow>
        {showNotes && updater.release ? (
          <div className="updates-notes" data-testid="updater-notes">
            <div className="updates-notes-title">{t("What's new in Pola {version}", { version: updater.release.version })}</div>
            <ul className="updates-notes-list">
              {updater.release.notes.map((note, index) => (
                <li key={index}>{note}</li>
              ))}
            </ul>
            {updater.release.notesUrl ? (
              <Button small onClick={() => void run('updater.openReleaseNotes')}>
                {t('Release notes')}
              </Button>
            ) : null}
          </div>
        ) : null}
        {ready ? (
          <>
            <FormRow label={t('Check for updates automatically')} sub={t('Pola checks a few seconds after launch and every 6 hours')}>
              <Switch
                label={t('Check for updates automatically')}
                checked={updater.autoCheck}
                disabled={working}
                onChange={(next) => void run('updater.setSettings', { autoCheck: next })}
              />
            </FormRow>
            <FormRow label={t('Download updates automatically')} sub={t('Downloads in the background and asks to restart when ready')}>
              <Switch
                label={t('Download updates automatically')}
                checked={updater.autoDownload}
                disabled={working}
                onChange={(next) => void run('updater.setSettings', { autoDownload: next })}
              />
            </FormRow>
          </>
        ) : null}
      </FormGroup>
    </>
  )
}
