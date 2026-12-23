import { describe, expect, it } from 'vitest'
import {
  activateLicense,
  deactivateLicense,
  LicenseError,
  serverBaseUrl,
  validateLicense,
  type FetchLike
} from './dodo'

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

interface Captured {
  url: string
  method: string
  authorization: string | null
  body: Record<string, string>
}

function capture(response: Response | (() => Response)): { fetchImpl: FetchLike; calls: Captured[] } {
  const calls: Captured[] = []
  const fetchImpl: FetchLike = async (input, init) => {
    calls.push({
      url: String(input),
      method: init?.method ?? 'GET',
      authorization: new Headers(init?.headers).get('Authorization'),
      body: JSON.parse(String(init?.body ?? '{}')) as Record<string, string>
    })
    return typeof response === 'function' ? response() : response
  }
  return { fetchImpl, calls }
}

describe('Dodo license client', () => {
  it('uses the documented live and test bases', () => {
    expect(serverBaseUrl('live')).toBe('https://live.dodopayments.com')
    expect(serverBaseUrl('test')).toBe('https://test.dodopayments.com')
  })

  it('activates without an Authorization header and trims the key', async () => {
    const { fetchImpl, calls } = capture(
      json({ id: 'lki_new', business_id: 'bus_1', customer: { email: 'buyer@example.com' }, product: { product_id: 'prod-1' } }, 201)
    )
    const activation = await activateLicense({
      server: 'live',
      key: '  KEY-1234\n',
      deviceName: 'Studio',
      fetchImpl
    })
    expect(activation).toEqual({
      instanceId: 'lki_new',
      email: 'buyer@example.com',
      productId: 'prod-1',
      businessId: 'bus_1'
    })
    expect(calls[0]).toEqual({
      url: 'https://live.dodopayments.com/licenses/activate',
      method: 'POST',
      authorization: null,
      body: { license_key: 'KEY-1234', name: 'Studio' }
    })
  })

  it('accepts the alternate product and email shapes', async () => {
    const { fetchImpl } = capture(json({ id: 'lki_new', email: 'a@example.com', product: { id: 'prod-2' } }))
    const activation = await activateLicense({ server: 'test', key: 'K', deviceName: 'Mac', fetchImpl })
    expect(activation).toEqual({ instanceId: 'lki_new', email: 'a@example.com', productId: 'prod-2', businessId: null })
  })

  it('refuses an empty key before sending a request', async () => {
    const { fetchImpl, calls } = capture(json({}))
    await expect(activateLicense({ server: 'test', key: '  ', deviceName: 'Mac', fetchImpl })).rejects.toMatchObject({
      code: 'empty_key'
    })
    expect(calls).toHaveLength(0)
  })

  it('maps activation statuses to readable errors', async () => {
    const cases: Array<[number, string]> = [
      [403, 'inactive'],
      [404, 'not_found'],
      [422, 'activation_limit'],
      [500, 'server']
    ]
    for (const [status, code] of cases) {
      const { fetchImpl } = capture(json({}, status))
      await expect(
        activateLicense({ server: 'test', key: 'K', deviceName: 'Mac', fetchImpl })
      ).rejects.toMatchObject({ code })
    }
    const unreadable = capture(json({}, 201))
    await expect(
      activateLicense({ server: 'test', key: 'K', deviceName: 'Mac', fetchImpl: unreadable.fetchImpl })
    ).rejects.toMatchObject({ code: 'unreadable' })
  })

  it('wraps network failures', async () => {
    const fetchImpl: FetchLike = async () => {
      throw new TypeError('fetch failed')
    }
    await expect(activateLicense({ server: 'test', key: 'K', deviceName: 'Mac', fetchImpl })).rejects.toMatchObject({
      code: 'network'
    })
  })

  it('validates with the instance id and treats 404 as invalid', async () => {
    const ok = capture(json({ valid: true }))
    expect(
      await validateLicense({ server: 'test', key: 'KEY-1234', instanceId: 'lki_abc', fetchImpl: ok.fetchImpl })
    ).toBe(true)
    expect(ok.calls[0]).toEqual({
      url: 'https://test.dodopayments.com/licenses/validate',
      method: 'POST',
      authorization: null,
      body: { license_key: 'KEY-1234', license_key_instance_id: 'lki_abc' }
    })

    const invalid = capture(json({ valid: false }))
    expect(
      await validateLicense({ server: 'test', key: 'KEY-1234', instanceId: 'lki_abc', fetchImpl: invalid.fetchImpl })
    ).toBe(false)

    const missing = capture(json({}, 404))
    expect(
      await validateLicense({ server: 'test', key: 'KEY-1234', instanceId: 'lki_abc', fetchImpl: missing.fetchImpl })
    ).toBe(false)

    const broken = capture(json({}, 502))
    await expect(
      validateLicense({ server: 'test', key: 'KEY-1234', instanceId: 'lki_abc', fetchImpl: broken.fetchImpl })
    ).rejects.toBeInstanceOf(LicenseError)
  })

  it('deactivates and accepts an instance that is already gone', async () => {
    for (const status of [200, 204, 403, 404]) {
      const { fetchImpl, calls } = capture(status === 204 ? new Response(null, { status }) : json({}, status))
      await deactivateLicense({ server: 'test', key: 'KEY-1234', instanceId: 'lki_abc', fetchImpl })
      expect(calls[0]?.url).toBe('https://test.dodopayments.com/licenses/deactivate')
    }
    const failed = capture(json({}, 500))
    await expect(
      deactivateLicense({ server: 'test', key: 'KEY-1234', instanceId: 'lki_abc', fetchImpl: failed.fetchImpl })
    ).rejects.toMatchObject({ code: 'server', status: 500 })
  })
})
