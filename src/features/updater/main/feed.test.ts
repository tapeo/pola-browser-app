import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { UpdaterError } from './errors'
import { checkForUpdate, fetchHttps, verifyManifestText, type FetchLike } from './feed'

function makeKeyPair(): { publicKey: string; privateKey: KeyObject } {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const der = Buffer.from(publicKey.export({ format: 'der', type: 'spki' }))
  return { publicKey: der.subarray(-32).toString('base64'), privateKey }
}

function payload(overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: 1,
    channel: 'stable',
    version: '1.0.2',
    buildVersion: 1012,
    releasedAt: '2026-12-28T10:00:00Z',
    minMacOS: '13.0',
    rolloutPercent: 100,
    downloadMode: 'direct',
    notes: ['Built-in automatic updates'],
    notesUrl: 'https://polabrowser.com/changelog',
    downloadPageUrl: 'https://polabrowser.com/download',
    artifact: {
      url: 'https://github.com/tapeo/pola-browser-app/releases/download/v1.0.2/Pola-1.0.2-arm64-mac.zip',
      sha256: 'a'.repeat(64),
      size: 1000
    },
    ...overrides
  }
}

function envelopeFor(manifest: unknown, privateKey: KeyObject): string {
  const bytes = Buffer.from(JSON.stringify(manifest), 'utf8')
  const signature = sign(null, bytes, privateKey).toString('base64')
  return JSON.stringify({ format: 'pola-update-envelope-v1', payload: bytes.toString('base64'), signature })
}

function response(body: string, status = 200, headers?: Record<string, string>): Response {
  return new Response(body, { status, headers })
}

const keys = makeKeyPair()

const baseOptions = {
  feedUrl: 'https://updates.polabrowser.com/v1/mac-arm64/latest.json',
  publicKey: keys.publicKey,
  currentVersion: '1.0.1',
  currentBuildVersion: 1010,
  systemVersion: '14.5.0',
  rolloutBucket: 50
}

describe('updater feed', () => {
  it('verifies a signed envelope and rejects tampered payloads', () => {
    const text = envelopeFor(payload(), keys.privateKey)
    const manifest = verifyManifestText(text, keys.publicKey)
    expect(manifest.version).toBe('1.0.2')

    const parsed = JSON.parse(text) as { payload: string; signature: string }
    const tamperedPayload = Buffer.from(JSON.stringify(payload({ version: '9.9.9' })), 'utf8').toString('base64')
    expect(() => verifyManifestText(JSON.stringify({ ...parsed, payload: tamperedPayload }), keys.publicKey)).toThrowError(UpdaterError)
    expect(() => verifyManifestText(JSON.stringify({ ...parsed, signature: Buffer.alloc(64).toString('base64') }), keys.publicKey)).toThrowError(UpdaterError)
    expect(() => verifyManifestText('not json', keys.publicKey)).toThrowError(UpdaterError)
  })

  it('rejects a manifest signed with another key', () => {
    const other = makeKeyPair()
    const text = envelopeFor(payload(), other.privateKey)
    try {
      verifyManifestText(text, keys.publicKey)
      throw new Error('should have thrown')
    } catch (error) {
      expect(error).toBeInstanceOf(UpdaterError)
      expect((error as UpdaterError).code).toBe('invalid_signature')
    }
  })

  it('returns available for a newer compatible release', async () => {
    const fetchImpl: FetchLike = async () => response(envelopeFor(payload(), keys.privateKey))
    const outcome = await checkForUpdate({ ...baseOptions, fetchImpl })
    expect(outcome.kind).toBe('available')
  })

  it('returns up_to_date for equal or older versions', async () => {
    const fetchImpl: FetchLike = async () => response(envelopeFor(payload({ version: '1.0.0', buildVersion: 1000 }), keys.privateKey))
    const outcome = await checkForUpdate({ ...baseOptions, fetchImpl })
    expect(outcome.kind).toBe('up_to_date')
  })

  it('returns incompatible_os when minMacOS is newer than the system', async () => {
    const fetchImpl: FetchLike = async () => response(envelopeFor(payload({ minMacOS: '15.0' }), keys.privateKey))
    const outcome = await checkForUpdate({ ...baseOptions, systemVersion: '14.5.0', fetchImpl })
    expect(outcome.kind).toBe('incompatible_os')
  })

  it('evaluates minWindows on win32 without comparing against minMacOS', async () => {
    const winPayload = payload({ minMacOS: undefined, minWindows: '10.0.19041' })
    const fetchImpl: FetchLike = async () => response(envelopeFor(winPayload, keys.privateKey))
    const ok = await checkForUpdate({
      ...baseOptions,
      platform: 'win32',
      systemVersion: '10.0.22631',
      fetchImpl
    })
    expect(ok.kind).toBe('available')

    const tooOld = await checkForUpdate({
      ...baseOptions,
      platform: 'win32',
      systemVersion: '10.0.18362',
      fetchImpl
    })
    expect(tooOld.kind).toBe('incompatible_os')
  })

  it('respects staged rollout buckets', async () => {
    const fetchImpl: FetchLike = async () => response(envelopeFor(payload({ rolloutPercent: 10 }), keys.privateKey))
    expect((await checkForUpdate({ ...baseOptions, rolloutBucket: 50, fetchImpl })).kind).toBe('up_to_date')
    expect((await checkForUpdate({ ...baseOptions, rolloutBucket: 5, fetchImpl })).kind).toBe('available')
  })

  it('follows HTTPS redirects and rejects downgrades to HTTP', async () => {
    const calls: string[] = []
    const redirecting: FetchLike = async (input) => {
      const url = String(input)
      calls.push(url)
      if (url === baseOptions.feedUrl) {
        return new Response(null, { status: 302, headers: { location: 'https://github.com/tapeo/pola-browser-app/releases/latest/download/latest.json' } })
      }
      return response(envelopeFor(payload(), keys.privateKey))
    }
    const outcome = await checkForUpdate({ ...baseOptions, fetchImpl: redirecting })
    expect(outcome.kind).toBe('available')
    expect(calls).toHaveLength(2)
    expect(calls[1]).toBe('https://github.com/tapeo/pola-browser-app/releases/latest/download/latest.json')

    const downgrade: FetchLike = async (input) => {
      if (String(input) === baseOptions.feedUrl) {
        return new Response(null, { status: 302, headers: { location: 'http://github.com/tapeo/pola-browser-app/latest.json' } })
      }
      throw new Error('should not follow')
    }
    await expect(checkForUpdate({ ...baseOptions, fetchImpl: downgrade })).rejects.toMatchObject({ code: 'insecure_url' })
  })

  it('rejects plain HTTP feed URLs and too many redirects', async () => {
    const fetchImpl: FetchLike = async () => response('{}')
    await expect(fetchHttps('http://updates.polabrowser.com/latest.json', fetchImpl)).rejects.toMatchObject({ code: 'insecure_url' })

    const loop: FetchLike = async () => new Response(null, { status: 302, headers: { location: 'https://updates.polabrowser.com/again' } })
    await expect(fetchHttps('https://updates.polabrowser.com/start', loop)).rejects.toMatchObject({ code: 'too_many_redirects' })
  })

  it('reports HTTP errors, missing config and unsupported gated mode', async () => {
    const failed: FetchLike = async () => response('{}', 503)
    await expect(checkForUpdate({ ...baseOptions, fetchImpl: failed })).rejects.toMatchObject({ code: 'http_status' })
    await expect(checkForUpdate({ ...baseOptions, feedUrl: '', fetchImpl: failed })).rejects.toMatchObject({ code: 'missing_feed_url' })
    await expect(checkForUpdate({ ...baseOptions, publicKey: '', fetchImpl: failed })).rejects.toMatchObject({ code: 'missing_public_key' })
    const gated: FetchLike = async () => response(envelopeFor(payload({ downloadMode: 'gated' }), keys.privateKey))
    await expect(checkForUpdate({ ...baseOptions, fetchImpl: gated })).rejects.toMatchObject({ code: 'unsupported_feature' })
  })
})
