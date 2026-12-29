import type { ReactNode } from 'react'
import type { ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { IconButton } from '@/shared/renderer/ui/components'
import { Icon } from '@/shared/renderer/ui/Icon'

const TRIAL_WARNING_DAYS = 3

interface LicenseNoticeState {
  urgent: boolean
  text: string
}

function licenseNoticeState(view: ViewState): LicenseNoticeState | null {
  const license = view.license
  if (!license) {
    return null
  }
  if (license.status === 'trial_expired') {
    return { urgent: true, text: t('Your free trial has ended') }
  }
  if (license.status === 'revoked') {
    return { urgent: true, text: t('License no longer valid') }
  }
  if (license.status === 'trial' && license.trialDaysLeft !== null && license.trialDaysLeft <= TRIAL_WARNING_DAYS) {
    if (license.trialDaysLeft === 1) {
      return { urgent: false, text: t('Free trial ends in {days} day', { days: license.trialDaysLeft }) }
    }
    return { urgent: false, text: t('Free trial ends in {days} days', { days: license.trialDaysLeft }) }
  }
  if (license.status === 'needs_connection') {
    return { urgent: false, text: t('Verify your license') }
  }
  return null
}

interface UpdateNoticeState {
  version: string
}

function updateNoticeState(view: ViewState): UpdateNoticeState | null {
  const updater = view.updater
  if (!updater || updater.status !== 'available' || !updater.release) {
    return null
  }
  if (updater.dismissedVersion === updater.release.version) {
    return null
  }
  return { version: updater.release.version }
}

export function TopNotices({ view }: { view: ViewState }): ReactNode {
  const license = licenseNoticeState(view)
  if (license) {
    let className = 'topbar-notice'
    if (license.urgent) {
      className += ' urgent'
    }
    return (
      <span className="topbar-notice-group">
        <button
          type="button"
          className={className}
          title={t('Open License settings')}
          onClick={() => void invoke('shell.openSettings', { section: 'license' })}
        >
          <Icon name="key" size={14} />
          <span className="topbar-notice-label">{license.text}</span>
        </button>
      </span>
    )
  }
  const update = updateNoticeState(view)
  if (!update) {
    return null
  }
  const label = t('Pola {version} is available', { version: update.version })
  return (
    <span className="topbar-notice-group">
      <button type="button" className="topbar-notice" title={label} onClick={() => void invoke('updater.openDownloadPage')}>
        <Icon name="download" size={14} />
        <span className="topbar-notice-label">{label}</span>
      </button>
      <IconButton small icon="close" label={t('Later')} title={t('Later')} onClick={() => void invoke('updater.dismiss')} />
    </span>
  )
}
