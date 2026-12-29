import { describe, expect, it } from 'vitest'
import { identityFromSubject, parseProvisioningProfile } from './release-setup.mjs'

describe('release setup certificate identity', () => {
  it('keeps the identity already written in the certificate name', () => {
    expect(
      identityFromSubject({
        commonName: 'Developer ID Application: Matteo Ricupero (4628GL8983)',
        teamId: '4628GL8983'
      })
    ).toBe('Developer ID Application: Matteo Ricupero (4628GL8983)')
  })

  it('builds the identity from a plain name', () => {
    expect(identityFromSubject({ commonName: 'Matteo Ricupero', teamId: '4628GL8983' })).toBe(
      'Developer ID Application: Matteo Ricupero (4628GL8983)'
    )
  })

  it('reads team and certificates from a provisioning profile', () => {
    const xml = `<plist><dict>
      <key>DeveloperCertificates</key>
      <array>
        <data>YWJj
        ZGVm</data>
      </array>
      <key>TeamIdentifier</key>
      <array>
        <string>4628GL8983</string>
      </array>
    </dict></plist>`
    expect(parseProvisioningProfile(xml)).toEqual({
      teamIds: ['4628GL8983'],
      certificates: ['YWJjZGVm']
    })
  })
})
