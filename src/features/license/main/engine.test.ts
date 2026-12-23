import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const electronState = vi.hoisted(() => ({
  dir: '',
  packaged: false,
  opened: [] as string[],
  available: true,
  encrypted: new Map<string, string>()
}))

vi.mock('electron', () => ({
  app: {
    getPath: () => electronState.dir,
    get isPackaged() {
      return electronState.packaged
    }
  },
  shell: {
    openExternal: async (url: string) => {
      electronState.opened.push(url)
    }
  },
  safeStorage: {
    isEncryptionAvailable: () => electronState.available,
    encryptString: (plain: string) => {
      const blob = `enc:${Buffer.from(plain, 'utf8').toString('hex')}`
      electronState.encrypted.set(blob, plain)
      return Buffer.from(blob, 'utf8')
    },
    decryptString: (buffer: Buffer) => {
      const blob = buffer.toString('utf8')
      const plain = electronState.encrypted.get(blob)
      if (!plain) {
        throw new Error('cannot decrypt')
      }
      return plain
    }
  }
}))

import { CommandRegistry } from '@/shared/main/commands'
import type { FeatureContext } from '@/shared/main/feature'
import { PURCHASE_URL } from '../shared/constants'
import { buildLicenseView, clearLicenseTestState, registerLicense, setLicenseTransport } from './index'
import type { FetchLike } from './dodo'

interface Call {
  url: string
  body: Record<string, string>
}

function makeCtx(): FeatureContext {
  return {
    store: {},
    commands: new CommandRegistry(),
    events: {},
    layout: {},
    view: { register: () => undefined, setBase: () => undefined, build: () => ({}) },
    ui: { notify: () => undefined, push: () => undefined },
    log: () => undefined,
    version: '1.0.1'
  } as unknown as FeatureContext
}

function makeTransport(handler: (url: string, body: Record<string, string>) => Response): { fetchImpl: FetchLike; calls: Call[] } {
  const calls: Call[] = []
  const fetchImpl: FetchLike = async (input, init) => {
    const url = String(input)
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, string>
    calls.push({ url, body })
    return handler(url, body)
  }
  return { fetchImpl, calls }
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

describe('license feature', () => {
  let ctx: FeatureContext
  let dir: string

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-license-'))
    electronState.dir = dir
    electronState.packaged = false
    electronState.opened = []
    electronState.available = true
    electronState.encrypted.clear()
    ctx = makeCtx()
    registerLicense(ctx)
  })

  afterEach(() => {
    clearLicenseTestState()
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('starts a seven-day trial on first launch', () => {
    const view = buildLicenseView()
    expect(view.status).toBe('trial')
    expect(view.trialDaysLeft).toBe(7)
    expect(view.trialEndsAt).toBe((view.trialStartedAt ?? 0) + 7 * 24 * 60 * 60 * 1000)
    expect(fs.readFileSync(path.join(dir, 'license.json'), 'utf8')).toContain('trialStartedAt')
  })

  it('activates a key, stores it encrypted and shows the active license', async () => {
    const { fetchImpl, calls } = makeTransport((url) => {
      if (url.endsWith('/licenses/activate')) {
        return json({ id: 'lki_new', customer: { email: 'buyer@example.com' }, product_id: 'prod-1' }, 201)
      }
      return json({}, 404)
    })
    setLicenseTransport(fetchImpl)
    const result = await ctx.commands.execute('license.activate', { key: '  KEY-1234  ' }, { source: 'ui' })
    expect(result.ok).toBe(true)
    expect(calls[0]?.url).toBe('https://test.dodopayments.com/licenses/activate')
    expect(calls[0]?.body.license_key).toBe('KEY-1234')
    expect(calls[0]?.body.name).toContain('Pola 1.0.1')
    const view = buildLicenseView()
    expect(view.status).toBe('active')
    expect(view.keyTail).toBe('1234')
    expect(view.email).toBe('buyer@example.com')
    expect(view.productId).toBe('prod-1')
    expect(view.unlocked).toBe(true)
    const saved = fs.readFileSync(path.join(dir, 'license.json'), 'utf8')
    expect(saved).not.toContain('KEY-1234')
    expect(saved).toContain('lki_new')
  })

  it('accepts only Pola products on the live server and frees the foreign instance', async () => {
    electronState.packaged = true
    const foreign = makeTransport(() => json({ id: 'lki_foreign', business_id: 'bus_other', product: { product_id: 'pdt_other' } }, 201))
    setLicenseTransport(foreign.fetchImpl)
    const rejected = await ctx.commands.execute('license.activate', { key: 'KEY-OTHER' }, { source: 'ui' })
    expect(rejected.ok).toBe(false)
    expect(JSON.stringify(rejected)).toContain('another product')
    expect(foreign.calls.map((call) => call.url)).toEqual([
      'https://live.dodopayments.com/licenses/activate',
      'https://live.dodopayments.com/licenses/deactivate'
    ])
    expect(foreign.calls[1]?.body).toEqual({ license_key: 'KEY-OTHER', license_key_instance_id: 'lki_foreign' })
    expect(buildLicenseView().status).not.toBe('active')
    expect(fs.readFileSync(path.join(dir, 'license.json'), 'utf8')).not.toContain('lki_foreign')

    const wrongBusiness = makeTransport(() =>
      json({ id: 'lki_x', business_id: 'bus_other', product: { product_id: 'pdt_0NuVU1Tw0cp9BjzZXAmY6' } }, 201)
    )
    setLicenseTransport(wrongBusiness.fetchImpl)
    expect((await ctx.commands.execute('license.activate', { key: 'KEY-X' }, { source: 'ui' })).ok).toBe(false)

    for (const productId of ['pdt_0NuVU1Tw0cp9BjzZXAmY6', 'pdt_0NuVThyC6mctwrg13yKOh']) {
      setLicenseTransport(
        makeTransport(() => json({ id: 'lki_ok', business_id: 'bus_0NVlAZwqwuvL0k7DgjiD2', product: { product_id: productId } }, 201))
          .fetchImpl
      )
      const accepted = await ctx.commands.execute('license.activate', { key: 'KEY-POLA' }, { source: 'ui' })
      expect(accepted.ok).toBe(true)
      expect(buildLicenseView().productId).toBe(productId)
      setLicenseTransport(makeTransport(() => json({}, 200)).fetchImpl)
      await ctx.commands.execute('license.deactivate', undefined, { source: 'ui' })
    }
  })

  it('ignores POLA_LICENSE_SERVER=test in a packaged build', async () => {
    electronState.packaged = true
    vi.stubEnv('POLA_LICENSE_SERVER', 'test')
    try {
      const { fetchImpl, calls } = makeTransport(() =>
        json({ id: 'lki_t', business_id: 'bus_0NVlAZwqwuvL0k7DgjiD2', product: { product_id: 'pdt_0NuVThyC6mctwrg13yKOh' } }, 201)
      )
      setLicenseTransport(fetchImpl)
      await ctx.commands.execute('license.activate', { key: 'KEY-1' }, { source: 'ui' })
      expect(calls[0]?.url).toBe('https://live.dodopayments.com/licenses/activate')
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('does not check ids on the test server', async () => {
    setLicenseTransport(makeTransport(() => json({ id: 'lki_t', business_id: 'bus_test', product: { product_id: 'pdt_test' } }, 201)).fetchImpl)
    const result = await ctx.commands.execute('license.activate', { key: 'KEY-T' }, { source: 'ui' })
    expect(result.ok).toBe(true)
  })

  it('rejects activation statuses with readable errors and stays not activated', async () => {
    for (const [status, expected] of [
      [404, 'does not exist'],
      [403, 'not active'],
      [422, 'another computer']
    ] as const) {
      setLicenseTransport(makeTransport(() => json({}, status)).fetchImpl)
      const result = await ctx.commands.execute('license.activate', { key: 'KEY-BAD' }, { source: 'ui' })
      expect(result.ok).toBe(false)
      expect(result.error).toContain(expected)
      expect(buildLicenseView().status).toBe('trial')
      expect(buildLicenseView().keyTail).toBeNull()
    }
  })

  it('refreshes the verification date on a valid check and stays active on network errors', async () => {
    setLicenseTransport(makeTransport(() => json({ id: 'lki_new', customer: { email: 'a@b.c' } }, 201)).fetchImpl)
    await ctx.commands.execute('license.activate', { key: 'KEY-1234' }, { source: 'ui' })
    const before = buildLicenseView().verifiedAt
    await new Promise((resolve) => setTimeout(resolve, 5))
    setLicenseTransport(makeTransport(() => json({ valid: true })).fetchImpl)
    const verified = await ctx.commands.execute('license.verify', undefined, { source: 'ui' })
    expect(verified.ok).toBe(true)
    expect(buildLicenseView().verifiedAt).toBeGreaterThan(before ?? 0)

    setLicenseTransport(
      makeTransport(() => {
        throw new TypeError('fetch failed')
      }).fetchImpl
    )
    const offline = await ctx.commands.execute('license.verify', undefined, { source: 'ui' })
    expect(offline.ok).toBe(false)
    expect(offline.error).toContain('could not reach')
    expect(buildLicenseView().status).toBe('active')
  })

  it('revokes and clears the key when the server answers invalid', async () => {
    setLicenseTransport(makeTransport(() => json({ id: 'lki_new' }, 201)).fetchImpl)
    await ctx.commands.execute('license.activate', { key: 'KEY-1234' }, { source: 'ui' })
    setLicenseTransport(makeTransport(() => json({ valid: false })).fetchImpl)
    const result = await ctx.commands.execute('license.verify', undefined, { source: 'ui' })
    expect(result.ok).toBe(true)
    const view = buildLicenseView()
    expect(view.status).toBe('revoked')
    expect(view.unlocked).toBe(false)
    expect(view.keyTail).toBeNull()
    const saved = fs.readFileSync(path.join(dir, 'license.json'), 'utf8')
    expect(saved).not.toContain('KEY-1234')
    expect(saved).toContain('lki_new')
  })

  it('reuses the kept activation when the same key is entered again after a revoke', async () => {
    setLicenseTransport(makeTransport(() => json({ id: 'lki_new' }, 201)).fetchImpl)
    await ctx.commands.execute('license.activate', { key: 'KEY-1234' }, { source: 'ui' })
    setLicenseTransport(makeTransport(() => json({ valid: false })).fetchImpl)
    await ctx.commands.execute('license.verify', undefined, { source: 'ui' })
    expect(buildLicenseView().status).toBe('revoked')
    const { fetchImpl, calls } = makeTransport(() => json({ valid: true }))
    setLicenseTransport(fetchImpl)
    const result = await ctx.commands.execute('license.activate', { key: 'KEY-1234' }, { source: 'ui' })
    expect(result.ok).toBe(true)
    expect(calls.map((call) => call.url)).toEqual(['https://test.dodopayments.com/licenses/validate'])
    expect(calls[0]?.body).toEqual({ license_key: 'KEY-1234', license_key_instance_id: 'lki_new' })
    expect(buildLicenseView().status).toBe('active')
  })

  it('activates again when the kept activation is no longer valid for the key', async () => {
    setLicenseTransport(makeTransport(() => json({ id: 'lki_old' }, 201)).fetchImpl)
    await ctx.commands.execute('license.activate', { key: 'KEY-1234' }, { source: 'ui' })
    setLicenseTransport(makeTransport(() => json({ valid: false })).fetchImpl)
    await ctx.commands.execute('license.verify', undefined, { source: 'ui' })
    const { fetchImpl, calls } = makeTransport((url) =>
      url.endsWith('/licenses/validate') ? json({ valid: false }) : json({ id: 'lki_fresh' }, 201)
    )
    setLicenseTransport(fetchImpl)
    const result = await ctx.commands.execute('license.activate', { key: 'KEY-9999' }, { source: 'ui' })
    expect(result.ok).toBe(true)
    expect(calls.map((call) => call.url)).toEqual([
      'https://test.dodopayments.com/licenses/validate',
      'https://test.dodopayments.com/licenses/activate'
    ])
    expect(fs.readFileSync(path.join(dir, 'license.json'), 'utf8')).toContain('lki_fresh')
  })

  it('forgets the activation completely when the user deactivates this computer', async () => {
    setLicenseTransport(makeTransport(() => json({ id: 'lki_new' }, 201)).fetchImpl)
    await ctx.commands.execute('license.activate', { key: 'KEY-1234' }, { source: 'ui' })
    setLicenseTransport(makeTransport(() => json({}, 200)).fetchImpl)
    await ctx.commands.execute('license.deactivate', undefined, { source: 'ui' })
    expect(fs.readFileSync(path.join(dir, 'license.json'), 'utf8')).not.toContain('lki_new')
  })

  it('deactivates this Mac and frees the key', async () => {
    setLicenseTransport(makeTransport(() => json({ id: 'lki_new' }, 201)).fetchImpl)
    await ctx.commands.execute('license.activate', { key: 'KEY-1234' }, { source: 'ui' })
    const { fetchImpl, calls } = makeTransport(() => json({}, 200))
    setLicenseTransport(fetchImpl)
    const result = await ctx.commands.execute('license.deactivate', undefined, { source: 'ui' })
    expect(result.ok).toBe(true)
    expect(calls[0]?.url).toBe('https://test.dodopayments.com/licenses/deactivate')
    expect(calls[0]?.body).toEqual({ license_key: 'KEY-1234', license_key_instance_id: 'lki_new' })
    const view = buildLicenseView()
    expect(view.status).toBe('trial')
    expect(view.trialStartedAt).not.toBeNull()
    expect(view.keyTail).toBeNull()
  })

  it('debug actions preview trial states and clear the active license', async () => {
    setLicenseTransport(makeTransport(() => json({ id: 'lki_new' }, 201)).fetchImpl)
    await ctx.commands.execute('license.activate', { key: 'KEY-1234' }, { source: 'ui' })
    const expired = await ctx.commands.execute('license.debug.setTrialDaysAgo', { daysAgo: 8 }, { source: 'ui' })
    expect(expired.ok).toBe(true)
    const expiredView = buildLicenseView()
    expect(expiredView.status).toBe('trial_expired')
    expect(expiredView.keyTail).toBeNull()
    expect(expiredView.trialDaysLeft).toBe(0)

    await ctx.commands.execute('license.debug.setTrialDaysAgo', { daysAgo: 4 }, { source: 'ui' })
    const ending = buildLicenseView()
    expect(ending.status).toBe('trial')
    expect(ending.trialDaysLeft).toBe(3)

    await ctx.commands.execute('license.debug.resetTrial', undefined, { source: 'ui' })
    expect(buildLicenseView().trialDaysLeft).toBe(7)
  })

  it('opens the purchase page', async () => {
    const result = await ctx.commands.execute('license.openPurchase', undefined, { source: 'ui' })
    expect(result.ok).toBe(true)
    expect(electronState.opened).toEqual([PURCHASE_URL])
  })
})
