import type { WebAuthnMode } from '@/shared/common/types'
import type { SignedEntitlements } from './entitlements'

export interface ActivationInput {
  platform: string
  macOSMajor: number
  entitlements: SignedEntitlements
  addonLoaded: boolean
  addonSupported: boolean
  addonFailure: string | null
}

export interface ActivationResult {
  mode: WebAuthnMode
  reason: string
}

export function parseMacOSMajor(version: string): number {
  const major = Number.parseInt(version.split('.')[0] ?? '', 10)
  if (Number.isFinite(major)) {
    return major
  }
  return 0
}

export function chooseWebAuthnActivation(input: ActivationInput): ActivationResult {
  if (input.platform !== 'darwin') {
    return { mode: 'off', reason: 'not macOS' }
  }
  if (!input.entitlements.browserPasskey) {
    if (input.entitlements.keychainAccessGroup) {
      return { mode: 'touchID', reason: 'keychain group without browser passkey entitlement' }
    }
    return { mode: 'off', reason: 'build without WebAuthn entitlements' }
  }
  if (input.macOSMajor < 14) {
    if (input.entitlements.keychainAccessGroup) {
      return { mode: 'touchID', reason: 'macOS older than 14' }
    }
    return { mode: 'off', reason: 'macOS older than 14 without keychain group' }
  }
  if (!input.addonLoaded) {
    return { mode: 'off', reason: input.addonFailure ?? 'native addon not loaded' }
  }
  if (!input.addonSupported) {
    return { mode: 'off', reason: 'native addon does not support this macOS' }
  }
  return { mode: 'native', reason: 'browser passkey entitlement, macOS 14+, native addon' }
}
