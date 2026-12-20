import { describe, expect, it } from 'vitest'
import { parseBrowserPasskey, parseEntitlements, parseKeychainAccessGroup } from './entitlements'

const plist = (body: string): string =>
  `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict>${body}</dict></plist>`

describe('parseKeychainAccessGroup', () => {
  it('extracts the webauthn group from keychain-access-groups', () => {
    const xml = plist(
      '<key>com.apple.application-identifier</key><string>TEAMID0000.com.example.pola</string>' +
        '<key>keychain-access-groups</key><array><string>TEAMID0000.com.example.pola</string><string>TEAMID0000.com.example.pola.webauthn</string></array>'
    )
    expect(parseKeychainAccessGroup(xml)).toBe('TEAMID0000.com.example.pola.webauthn')
  })

  it('returns null when the entitlement is absent', () => {
    const xml = plist('<key>com.apple.security.cs.allow-jit</key><true/>')
    expect(parseKeychainAccessGroup(xml)).toBeNull()
  })

  it('returns null when no group ends with .webauthn', () => {
    const xml = plist('<key>keychain-access-groups</key><array><string>TEAMID0000.com.example.pola</string></array>')
    expect(parseKeychainAccessGroup(xml)).toBeNull()
  })

  it('tolerates whitespace and newlines in the plist', () => {
    const xml = plist(
      '<key> keychain-access-groups </key>\n<array>\n  <string> TEAMID0000.com.example.pola.webauthn </string>\n</array>'
    )
    expect(parseKeychainAccessGroup(xml)).toBe('TEAMID0000.com.example.pola.webauthn')
  })

  it('returns null for empty input', () => {
    expect(parseKeychainAccessGroup('')).toBeNull()
  })
})

describe('parseBrowserPasskey', () => {
  it('detects the browser public key credential entitlement', () => {
    const xml = plist('<key>com.apple.developer.web-browser.public-key-credential</key><true/>')
    expect(parseBrowserPasskey(xml)).toBe(true)
  })

  it('returns false when the entitlement is false or absent', () => {
    const xml = plist(
      '<key>com.apple.developer.web-browser.public-key-credential</key><false/>' + '<key>com.apple.security.cs.allow-jit</key><true/>'
    )
    expect(parseBrowserPasskey(xml)).toBe(false)
  })

  it('reads both entitlements together', () => {
    const xml = plist(
      '<key>keychain-access-groups</key><array><string>TEAMID0000.com.example.pola.webauthn</string></array>' +
        '<key>com.apple.developer.web-browser.public-key-credential</key><true/>'
    )
    expect(parseEntitlements(xml)).toEqual({
      keychainAccessGroup: 'TEAMID0000.com.example.pola.webauthn',
      browserPasskey: true
    })
  })
})
