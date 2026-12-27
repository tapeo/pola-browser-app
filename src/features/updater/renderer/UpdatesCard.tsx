import { useState } from 'react'
import type { ReactNode } from 'react'
import type { UpdaterView } from '@/shared/common/types'
import { currentLocale, t } from '@/shared/renderer/i18n'
import { invokeOrThrow } from '@/shared/renderer/pola'
import { currentPlatformCopy, currentRendererPlatform } from '@/shared/renderer/platform'
import { Button, FormGroup, FormRow, Switch } from '@/shared/renderer/ui/components'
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
    return t('This build does not check for updates. Official builds are on polabrowser.com')
  }
  if (view.capability === 'dev_build') {
    return t('Update checks are off in development builds')
  }
  return null
}

function installHint(): string {
  const platform = currentRendererPlatform()
  if (platform === 'win32') {
    return t('Download the installer, quit Pola and run it. Your data stays in place.')
  }
  if (platform === 'linux') {
    return t('Download the .deb, .rpm or AppImage, quit Pola and replace the installed version. Your data stays in place.')
  }
  return t('Download the DMG, quit Pola and drag the new version to Applications. Your data stays in place.')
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
        sub: t('You have Pola {version}. {hint}', { version: view.currentVersion, hint: installHint() })
      }
    case 'incompatible_os': {
      const platform = currentRendererPlatform()
      const osName = currentPlatformCopy().osName
      let requiredVersion = view.release?.minMacOS ?? ''
      if (platform === 'win32') {
        requiredVersion = view.release?.minWindows ?? ''
      } else if (platform === 'linux') {
        requiredVersion = view.release?.minLinux ?? ''
      }
      return {
        title: view.release && requiredVersion
          ? t('Pola {version} needs {os} {required}', { version: view.release.version, os: osName, required: requiredVersion })
          : t('Update needs a newer {os}', { os: osName }),
        sub: t('You have Pola {version}', { version: view.currentVersion })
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
  const showNotes = hasRelease && (updater.status === 'available' || updater.status === 'incompatible_os')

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
        <FormRow label={t('Update actions')}>
          {ready && updater.status === 'available' ? (
            <Button
              variant="primary"
              data-testid="updater-download"
              disabled={working}
              onClick={() => void run('updater.openDownloadPage')}
            >
              {t('Download')}
            </Button>
          ) : null}
          {ready ? (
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
          {!ready || updater.status === 'error' ? (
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
          <FormRow label={t('Check for updates automatically')} sub={t('Pola checks a few seconds after launch and every 6 hours')}>
            <Switch
              label={t('Check for updates automatically')}
              checked={updater.autoCheck}
              disabled={working}
              onChange={(next) => void run('updater.setSettings', { autoCheck: next })}
            />
          </FormRow>
        ) : null}
      </FormGroup>
    </>
  )
}
