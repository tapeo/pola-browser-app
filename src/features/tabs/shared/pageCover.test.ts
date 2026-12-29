import { describe, expect, it } from 'vitest'

import { pageCoverFor } from './pageCover'

const base = { crashed: false, interrupted: false, error: null, site: 'example.com' }

describe('pageCoverFor', () => {
  it('returns null while there is no cover', () => {
    expect(pageCoverFor(base)).toBeNull()
  })

  it('explains common connection errors and keeps the technical detail', () => {
    const dns = pageCoverFor({ ...base, error: { code: -105, description: 'ERR_NAME_NOT_RESOLVED', url: 'https://example.com' } })
    expect(dns?.titleKey).toBe('Could not find {site}')
    expect(dns?.titleParams).toEqual({ site: 'example.com' })
    expect(dns?.detail).toBe('ERR_NAME_NOT_RESOLVED (-105)')
    expect(dns?.actionKey).toBe('Try again')

    const refused = pageCoverFor({ ...base, error: { code: -102, description: 'ERR_CONNECTION_REFUSED', url: 'https://example.com' } })
    expect(refused?.titleKey).toBe('The site refused the connection')

    const certificate = pageCoverFor({ ...base, error: { code: -202, description: 'ERR_CERT_AUTHORITY_INVALID', url: 'https://example.com' } })
    expect(certificate?.titleKey).toBe('The site has a certificate problem')
    expect(certificate?.actionKey).toBe('Try again')
  })

  it('labels interrupted loads and crashes with Reload', () => {
    const interrupted = pageCoverFor({ ...base, interrupted: true })
    expect(interrupted).toMatchObject({ kind: 'interrupted', titleKey: 'Page not loaded', actionKey: 'Reload' })
    const crashed = pageCoverFor({ ...base, crashed: true })
    expect(crashed).toMatchObject({ kind: 'crashed', titleKey: 'This tab crashed', actionKey: 'Reload' })
  })
})
