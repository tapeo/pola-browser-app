import { describe, expect, it } from 'vitest'
import { buildDistArgs } from './dist.mjs'

describe('dist script argument builder', () => {
  it('defaults to macOS arm64 ad-hoc on darwin and uses Developer ID when available', () => {
    const adhoc = buildDistArgs({ hostPlatform: 'darwin', env: {}, argv: [] })
    expect(adhoc).toEqual({
      target: 'darwin',
      arch: 'arm64',
      args: ['exec', 'electron-builder', '--mac', '--arm64'],
      signingMode: 'adhoc'
    })

    const signed = buildDistArgs({
      hostPlatform: 'darwin',
      env: { POLA_SIGN_IDENTITY: 'Developer ID Application: Pola (TEAM)' },
      argv: [],
      hasMacIdentity: () => true
    })
    expect(signed.signingMode).toBe('developer-id')
    expect(signed.args).toContain('-c.mac.identity=Developer ID Application: Pola (TEAM)')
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
