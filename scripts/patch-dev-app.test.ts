import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  expandHome,
  extractIdentityHash,
  hasSignedEntitlements,
  isKeychainUnlockedOutput,
  parseEnvText,
  validateProvisioningProfileXml
} from './patch-dev-app.mjs'

const TEST_IDENTITY = 'Developer ID Application: Example Dev (TEAMID0000)'
const TEST_APP_ID = 'TEAMID0000.com.example.pola'

describe('patch-dev-app helpers', () => {
  it('parses env files with comments and quoted values', () => {
    const parsed = parseEnvText(`
      # comment
      POLA_PROVISIONING_PROFILE="/Users/alice/.config/pola/profile.provisionprofile"
      APPLE_API_KEY='~/keys/AuthKey.p8'
      EMPTY=
      INVALID_LINE
    `)
    expect(parsed).toEqual({
      POLA_PROVISIONING_PROFILE: '/Users/alice/.config/pola/profile.provisionprofile',
      APPLE_API_KEY: '~/keys/AuthKey.p8',
      EMPTY: ''
    })
  })

  it('expands leading tilde paths', () => {
    expect(expandHome('~/foo/bar', '/Users/alice')).toBe(path.join('/Users/alice', 'foo/bar'))
    expect(expandHome('~', '/Users/alice')).toBe('/Users/alice')
    expect(expandHome('/abs/path', '/Users/alice')).toBe('/abs/path')
    expect(expandHome('   ', '/Users/alice')).toBe('')
  })

  it('extracts the SHA-1 hash for the Developer ID identity even with duplicate rows', () => {
    const output = [
      '  1) 16B149793156874785AFDD22F7DBAB930C9E2C60 "Apple Development: Example Dev (OTHER00000)"',
      `  4) 0F92A8B35FD94B4B2B5910DB2759DAD1830735DF "${TEST_IDENTITY}"`,
      `  5) 0F92A8B35FD94B4B2B5910DB2759DAD1830735DF "${TEST_IDENTITY}"`,
      '     5 valid identities found'
    ].join('\n')
    expect(extractIdentityHash(output, TEST_IDENTITY)).toBe('0F92A8B35FD94B4B2B5910DB2759DAD1830735DF')
    expect(extractIdentityHash('0 valid identities found')).toBeNull()
  })

  it('validates a Developer ID provisioning profile with passkey capability', () => {
    const validXml = `
      <plist version="1.0"><dict>
        <key>ProvisionsAllDevices</key><true/>
        <key>Entitlements</key><dict>
          <key>com.apple.application-identifier</key><string>${TEST_APP_ID}</string>
          <key>com.apple.developer.web-browser.public-key-credential</key><true/>
        </dict>
      </dict></plist>
    `
    expect(validateProvisioningProfileXml(validXml, TEST_APP_ID)).toEqual({ ok: true, reason: null })

    const wrongAppId = validXml.replace(TEST_APP_ID, 'TEAMID0000.com.example.pola.dev')
    expect(validateProvisioningProfileXml(wrongAppId, TEST_APP_ID).ok).toBe(false)

    const missingPasskey = validXml.replace('<key>com.apple.developer.web-browser.public-key-credential</key><true/>', '')
    expect(validateProvisioningProfileXml(missingPasskey, TEST_APP_ID).ok).toBe(false)

    const missingAllDevices = validXml.replace('<key>ProvisionsAllDevices</key><true/>', '')
    expect(validateProvisioningProfileXml(missingAllDevices, TEST_APP_ID).ok).toBe(false)
  })

  it('checks signed app entitlements XML', () => {
    const signedXml = `
      <plist version="1.0"><dict>
        <key>com.apple.application-identifier</key><string>${TEST_APP_ID}</string>
        <key>com.apple.developer.web-browser.public-key-credential</key><true/>
      </dict></plist>
    `
    expect(hasSignedEntitlements(signedXml, TEST_APP_ID)).toBe(true)
    expect(hasSignedEntitlements('<plist><dict></dict></plist>', TEST_APP_ID)).toBe(false)
  })

  it('detects locked vs unlocked keychain output', () => {
    expect(isKeychainUnlockedOutput(0, 'Keychain "/Users/alice/Library/Keychains/login.keychain-db" timeout=300s')).toBe(true)
    expect(isKeychainUnlockedOutput(36, 'security: SecKeychainCopySettings: User interaction is not allowed.')).toBe(false)
    expect(isKeychainUnlockedOutput(0, 'keychainLocked')).toBe(false)
  })
})
