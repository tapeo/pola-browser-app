import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { PushStore, type SecretCodec, type StoredSubscription } from './store'

const codec: SecretCodec = {
  encrypt: (plain) => `x:${plain}`,
  decrypt: (blob) => (blob.startsWith('x:') ? blob.slice(2) : null)
}

function record(overrides: Partial<StoredSubscription> = {}): StoredSubscription {
  return {
    channelId: 'c1',
    profileId: 'p1',
    scope: 'https://example.com/',
    origin: 'https://example.com',
    endpoint: 'https://push/e/1',
    applicationServerKey: null,
    publicKey: 'pub',
    secret: codec.encrypt(JSON.stringify({ privateKey: 'priv', auth: 'auth' })),
    createdAt: 1,
    ...overrides
  }
}

describe('PushStore', () => {
  let dir: string
  let file: string
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-push-'))
    file = path.join(dir, 'push.json')
  })
  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('persists and reloads subscriptions and the uaid', () => {
    const store = new PushStore(file, codec)
    store.load()
    store.upsert(record())
    store.setUaid('p1', 'wss://s/', 'uaid-1')
    const reloaded = new PushStore(file, codec)
    reloaded.load()
    expect(reloaded.list()).toHaveLength(1)
    expect(reloaded.find('p1', 'https://example.com/')?.channelId).toBe('c1')
    expect(reloaded.uaid('p1', 'wss://s/')).toBe('uaid-1')
    expect(reloaded.uaid('p1', 'wss://other/')).toBeNull()
  })

  it('replaces the subscription of the same scope and profile', () => {
    const store = new PushStore(file, codec)
    store.upsert(record())
    store.upsert(record({ channelId: 'c2', endpoint: 'https://push/e/2' }))
    expect(store.list().map((item) => item.channelId)).toEqual(['c2'])
    store.upsert(record({ profileId: 'p2' }))
    expect(store.list()).toHaveLength(2)
  })

  it('removes by channel and by profile', () => {
    const store = new PushStore(file, codec)
    store.upsert(record())
    store.upsert(record({ profileId: 'p2', channelId: 'c9' }))
    store.setUaid('p2', 'wss://s/', 'u2')
    store.remove('p1', 'c1')
    expect(store.profileIds()).toEqual(['p2'])
    store.removeProfile('p2')
    expect(store.list()).toEqual([])
    expect(store.uaid('p2', 'wss://s/')).toBeNull()
  })

  it('drops records whose secrets cannot be decrypted', () => {
    const store = new PushStore(file, codec)
    store.upsert(record())
    store.upsert(record({ profileId: 'p2', channelId: 'c2', secret: 'broken' }))
    const reloaded = new PushStore(file, codec)
    reloaded.load()
    expect(reloaded.list().map((item) => item.profileId)).toEqual(['p1'])
  })

  it('seals and opens secrets', () => {
    const store = new PushStore(file, codec)
    const sealed = store.seal({ privateKey: 'a', auth: 'b' })
    expect(store.open(record({ secret: sealed }))).toEqual({ privateKey: 'a', auth: 'b' })
    expect(store.open(record({ secret: 'broken' }))).toBeNull()
  })

  it('ignores a corrupt file and writes it with private permissions', () => {
    fs.writeFileSync(file, '{not json')
    const store = new PushStore(file, codec)
    store.load()
    expect(store.list()).toEqual([])
    store.upsert(record())
    if (process.platform !== 'win32') {
      expect(fs.statSync(file).mode & 0o777).toBe(0o600)
    }
  })
})
