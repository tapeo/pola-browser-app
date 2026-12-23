import { describe, expect, it } from 'vitest'
import { buildDistArgs, listDeveloperIdNames, toBuilderIdentity } from './dist.mjs'

const KEYCHAIN_OUTPUT = [
  '  1) 1111111111111111111111111111111111111111 "Apple Development: Example Dev (EXAMPLE001)"',
  '  2) 2222222222222222222222222222222222222222 "Developer ID Application: Example Org (EXAMPLE002)"',
  '  3) 2222222222222222222222222222222222222222 "Developer ID Application: Example Org (EXAMPLE002)"',
  '     3 valid identities found'
].join('\n')

describe('dist script argument builder', () => {
  it('defaults to macOS arm64 ad-hoc on darwin when no keychain identity exists', () => {
    const adhoc = buildDistArgs({ hostPlatform: 'darwin', env: {}, argv: [], readIdentities: () => '0 valid identities found' })
    expect(adhoc).toEqual({
      target: 'darwin',
      arch: 'arm64',
      args: ['exec', 'electron-builder', '--mac', '--arm64'],
      signingMode: 'adhoc'
    })
  })

  it('uses the single Developer ID identity from the keychain when POLA_SIGN_IDENTITY is unset', () => {
    const detected = buildDistArgs({
      hostPlatform: 'darwin',
      env: {},
      argv: [],
      readIdentities: () => KEYCHAIN_OUTPUT
    })
    expect(detected.signingMode).toBe('developer-id')
    expect(detected.identity).toBe('Developer ID Application: Example Org (EXAMPLE002)')
    expect(detected.args).toContain('-c.mac.identity=Example Org (EXAMPLE002)')
  })

  it('stays ad-hoc when several Developer ID identities exist and none is chosen', () => {
    const ambiguous = buildDistArgs({
      hostPlatform: 'darwin',
      env: {},
      argv: [],
      readIdentities: () =>
        `${KEYCHAIN_OUTPUT}\n  4) 3333333333333333333333333333333333333333 "Developer ID Application: Other Org (EXAMPLE003)"`
    })
    expect(ambiguous.signingMode).toBe('adhoc')
  })

  it('uses POLA_SIGN_IDENTITY when it is in the keychain, and ad-hoc when it is not', () => {
    const signed = buildDistArgs({
      hostPlatform: 'darwin',
      env: { POLA_SIGN_IDENTITY: 'Developer ID Application: Example Org (EXAMPLE002)' },
      argv: [],
      readIdentities: () => KEYCHAIN_OUTPUT
    })
    expect(signed.signingMode).toBe('developer-id')
    expect(signed.args).toContain('-c.mac.identity=Example Org (EXAMPLE002)')

    const missing = buildDistArgs({
      hostPlatform: 'darwin',
      env: { POLA_SIGN_IDENTITY: 'Developer ID Application: Someone Else (NOPE)' },
      argv: [],
      readIdentities: () => KEYCHAIN_OUTPUT
    })
    expect(missing.signingMode).toBe('adhoc')
  })

  it('forces ad-hoc with POLA_SIGN_IDENTITY=-, even when an identity exists', () => {
    const forced = buildDistArgs({
      hostPlatform: 'darwin',
      env: { POLA_SIGN_IDENTITY: '-' },
      argv: [],
      readIdentities: () => KEYCHAIN_OUTPUT
    })
    expect(forced.signingMode).toBe('adhoc')
  })

  it('stays ad-hoc when the keychain cannot be read', () => {
    const unreadable = buildDistArgs({ hostPlatform: 'darwin', env: {}, argv: [], readIdentities: () => null })
    expect(unreadable.signingMode).toBe('adhoc')
  })

  it('lists each Developer ID name once', () => {
    expect(listDeveloperIdNames(KEYCHAIN_OUTPUT)).toEqual(['Developer ID Application: Example Org (EXAMPLE002)'])
  })

  it('strips the Developer ID prefix for electron-builder', () => {
    expect(toBuilderIdentity('Developer ID Application: Example Org (EXAMPLE002)')).toBe('Example Org (EXAMPLE002)')
    expect(toBuilderIdentity('Example Org (EXAMPLE002)')).toBe('Example Org (EXAMPLE002)')
  })

  it('builds Linux deb and rpm arguments for x64', () => {
    const host = buildDistArgs({ hostPlatform: 'linux', env: {}, argv: [] })
    expect(host).toEqual({
      target: 'linux',
      arch: 'x64',
      args: ['exec', 'electron-builder', '--linux', '--x64'],
      signingMode: 'unsigned'
    })

    const fromMac = buildDistArgs({ hostPlatform: 'darwin', env: {}, argv: ['--linux'] })
    expect(fromMac).toEqual({
      target: 'linux',
      arch: 'x64',
      args: ['exec', 'electron-builder', '--linux', '--x64'],
      signingMode: 'unsigned'
    })
  })

  it('builds Windows NSIS arguments for unsigned, PFX, and Azure Trusted Signing modes', () => {
    const unsigned = buildDistArgs({ hostPlatform: 'win32', env: {}, argv: [] })
    expect(unsigned).toEqual({
      target: 'win32',
      arch: 'x64',
      args: ['exec', 'electron-builder', '--win', '--x64'],
      signingMode: 'unsigned'
    })

    const pfx = buildDistArgs({
      hostPlatform: 'win32',
      env: { WIN_CSC_LINK: 'C:\\certs\\pola.pfx' },
      argv: ['--arch', 'arm64']
    })
    expect(pfx).toEqual({
      target: 'win32',
      arch: 'arm64',
      args: ['exec', 'electron-builder', '--win', '--arm64'],
      signingMode: 'pfx'
    })

    const azure = buildDistArgs({
      hostPlatform: 'darwin',
      env: {
        AZURE_SIGN_ENDPOINT: 'https://eus.codesigning.azure.net/',
        AZURE_SIGN_ACCOUNT: 'pola-acct',
        AZURE_SIGN_CERT_PROFILE: 'pola-prof',
        AZURE_SIGN_PUBLISHER: 'CN=Pola Browser'
      },
      argv: ['--win']
    })
    expect(azure.signingMode).toBe('azure')
    expect(azure.args).toContain('-c.win.signtoolOptions=null')
    expect(azure.args).toContain('-c.win.azureSignOptions.endpoint=https://eus.codesigning.azure.net/')
    expect(azure.args).toContain('-c.win.azureSignOptions.codeSigningAccountName=pola-acct')
    expect(azure.args).toContain('-c.win.azureSignOptions.certificateProfileName=pola-prof')
    expect(azure.args).toContain('-c.win.azureSignOptions.publisherName=CN=Pola Browser')
  })
})
