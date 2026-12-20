import type { ReactNode } from 'react'
import { invoke } from '@/shared/renderer/pola'
import { useLicense } from './useLicense'

export function LicenseNotice(): ReactNode {
  const license = useLicense()
  if (!license) {
    return null
  }
  let text: string | null = null
  if (license.status === 'trial' && license.trialDaysLeft !== null && license.trialDaysLeft <= 3) {
    text = `Trial ends in ${license.trialDaysLeft} ${license.trialDaysLeft === 1 ? 'day' : 'days'}`
  } else if (license.status === 'trial_expired') {
    text = 'Trial ended'
  } else if (license.status === 'revoked') {
    text = 'License invalid'
  } else if (license.status === 'needs_connection') {
    text = 'Verify license'
  }
  if (!text) {
    return null
  }
  return (
    <button
      type="button"
      className="license-notice"
      data-part="license-notice"
      title="Open License settings"
      onClick={() => void invoke('shell.openSettings', { section: 'license' })}
    >
      {text}
    </button>
  )
}
