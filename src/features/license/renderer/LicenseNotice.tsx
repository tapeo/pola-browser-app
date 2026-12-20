import type { ReactNode } from 'react'
import type { LicenseView } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { Button } from '@/shared/renderer/ui/components'
import { useLicense } from './useLicense'

const TRIAL_WARNING_DAYS = 3

function openLicenseSettings(): void {
  void invoke('shell.openSettings', { section: 'license' })
}

function openPurchase(): void {
  void invoke('license.openPurchase')
}

function bannerText(license: LicenseView): string | null {
  if (license.status === 'trial' && license.trialDaysLeft !== null && license.trialDaysLeft <= TRIAL_WARNING_DAYS) {
    let unit = 'days'
    if (license.trialDaysLeft === 1) {
      unit = 'day'
    }
    return `Free trial ends in ${license.trialDaysLeft} ${unit}`
  }
  if (license.status === 'needs_connection') {
    return 'Verify your license'
  }
  return null
}

function LicenseBanner({ text }: { text: string }): ReactNode {
  return (
    <button
      type="button"
      className="license-banner"
      data-part="license-notice"
      data-variant="banner"
      title="Open License settings"
      onClick={openLicenseSettings}
    >
      {text}
    </button>
  )
}

function LicenseCard({ title, message }: { title: string; message: string }): ReactNode {
  return (
    <div className="license-card" role="alert" data-part="license-notice" data-variant="card">
      <div className="license-card-title">{title}</div>
      <div className="license-card-message">{message}</div>
      <div className="license-card-actions">
        <Button variant="primary" small onClick={openPurchase}>
          Buy a license
        </Button>
        <Button small onClick={openLicenseSettings}>
          Enter key
        </Button>
      </div>
    </div>
  )
}

export function LicenseNotice(): ReactNode {
  const license = useLicense()
  if (!license) {
    return null
  }
  if (license.status === 'trial_expired') {
    return <LicenseCard title="Your free trial has ended" message="Buy a license to keep using Pola and support its development." />
  }
  if (license.status === 'revoked') {
    return <LicenseCard title="License no longer valid" message="Enter a valid key or buy a new license to keep using Pola." />
  }
  const text = bannerText(license)
  if (!text) {
    return null
  }
  return <LicenseBanner text={text} />
}
