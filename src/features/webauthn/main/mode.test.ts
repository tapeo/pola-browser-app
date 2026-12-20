import { describe, expect, it } from 'vitest'
import { chooseWebAuthnActivation, parseMacOSMajor } from './mode'

const signed = {
  keychainAccessGroup: 'TEAMID0000.com.example.pola.webauthn',
  browserPasskey: true
}

describe('chooseWebAuthnActivation', () => {
  it('chooses native mode when entitlement, macOS 14 and addon are available', () => {
    expect(
      chooseWebAuthnActivation({ platform: 'darwin', macOSMajor: 14, entitlements: signed, addonLoaded: true, addonSupported: true, addonFailure: null }).mode
    ).toBe('native')
  })

  it('chooses touchID only when the keychain group entitlement is present', () => {
    const entitlements = { keychainAccessGroup: 'TEAMID0000.com.example.pola.webauthn', browserPasskey: false }
    expect(
      chooseWebAuthnActivation({ platform: 'darwin', macOSMajor: 27, entitlements, addonLoaded: false, addonSupported: false, addonFailure: null }).mode
    ).toBe('touchID')
  })

  it('stays off on ad-hoc builds without entitlements', () => {
    const entitlements = { keychainAccessGroup: null, browserPasskey: false }
    expect(
      chooseWebAuthnActivation({ platform: 'darwin', macOSMajor: 27, entitlements, addonLoaded: false, addonSupported: false, addonFailure: null }).mode
    ).toBe('off')
  })

  it('falls back to touchID on macOS 13 with the keychain group', () => {
    expect(
      chooseWebAuthnActivation({ platform: 'darwin', macOSMajor: 13, entitlements: signed, addonLoaded: true, addonSupported: false, addonFailure: null }).mode
    ).toBe('touchID')
  })

  it('stays off when the native addon is missing', () => {
    const result = chooseWebAuthnActivation({
      platform: 'darwin',
      macOSMajor: 27,
      entitlements: signed,
      addonLoaded: false,
      addonSupported: false,
      addonFailure: 'boom'
    })
    expect(result.mode).toBe('off')
    expect(result.reason).toBe('boom')
  })

  it('stays off on other platforms', () => {
    expect(
      chooseWebAuthnActivation({ platform: 'linux', macOSMajor: 27, entitlements: signed, addonLoaded: true, addonSupported: true, addonFailure: null }).mode
    ).toBe('off')
  })
})

describe('parseMacOSMajor', () => {
  it('reads the major version from a system version string', () => {
    expect(parseMacOSMajor('27.2.0')).toBe(27)
    expect(parseMacOSMajor('')).toBe(0)
  })
})
