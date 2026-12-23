import { beforeEach, describe, expect, it } from 'vitest'
import { ACK_DROP, ACK_SUCCESS, AutopushClient, type PushNotificationMessage, type SocketLike } from './autopush'

class FakeSocket implements SocketLike {
  readyState = 0
  sent: Record<string, unknown>[] = []
  raw: string[] = []
  private listeners: Record<string, ((event: never) => void)[]> = {}
  constructor(readonly url: string) {}
  addEventListener(type: string, listener: (event: never) => void): void {
    this.listeners[type] = [...(this.listeners[type] ?? []), listener]
  }
  send(data: string): void {
    this.raw.push(data)
    if (data !== '{}') {
      this.sent.push(JSON.parse(data) as Record<string, unknown>)
    }
  }
  close(): void {
    this.readyState = 3
    this.emit('close', {})
  }
  open(): void {
    this.readyState = 1
    this.emit('open', {})
  }
  receive(message: unknown): void {
    this.emit('message', { data: JSON.stringify(message) })
  }
  emit(type: string, event: unknown): void {
    for (const listener of this.listeners[type] ?? []) {
      listener(event as never)
    }
  }
}

interface Harness {
  sockets: FakeSocket[]
  client: AutopushClient
  state: { uaid: string | null; lost: number; channels: string[]; notifications: PushNotificationMessage[]; code: number }
  timers: { pending: { callback: () => void; ms: number; id: number }[]; run(ms: number): void }
}

function setup(): Harness {
  const sockets: FakeSocket[] = []
  const state: Harness['state'] = { uaid: null, lost: 0, channels: ['c1'], notifications: [], code: ACK_SUCCESS }
  let nextId = 1
  const timers: Harness['timers'] = {
    pending: [],
    run(ms: number) {
      const due = timers.pending.filter((entry) => entry.ms <= ms)
      timers.pending = timers.pending.filter((entry) => entry.ms > ms)
      for (const entry of due) {
        entry.callback()
      }
    }
  }
  const client = new AutopushClient({
    url: 'wss://push.example/',
    createSocket: (url) => {
      const socket = new FakeSocket(url)
      sockets.push(socket)
      return socket
    },
    getUaid: () => state.uaid,
    setUaid: (uaid) => {
      state.uaid = uaid
    },
    getChannels: () => state.channels,
    onSubscriptionsLost: () => {
      state.lost += 1
    },
    onNotification: async (message) => {
      state.notifications.push(message)
      return state.code
    },
    timers: {
      setTimeout: (callback, ms) => {
        const id = nextId
        nextId += 1
        timers.pending.push({ callback, ms, id })
        return id
      },
      clearTimeout: (handle) => {
        timers.pending = timers.pending.filter((entry) => entry.id !== handle)
      }
    }
  })
  return { sockets, client, state, timers }
}

function hello(socket: FakeSocket, uaid: string): void {
  socket.receive({ messageType: 'hello', uaid, status: 200, use_webpush: true })
}

describe('AutopushClient', () => {
  let harness: Harness
  beforeEach(() => {
    harness = setup()
  })

  it('sends hello with the stored uaid and channels', () => {
    harness.state.uaid = 'u1'
    harness.client.start()
    harness.sockets[0].open()
    expect(harness.sockets[0].sent[0]).toMatchObject({ messageType: 'hello', uaid: 'u1', channelIDs: ['c1'], use_webpush: true })
    hello(harness.sockets[0], 'u1')
    expect(harness.client.isReady).toBe(true)
    expect(harness.state.lost).toBe(0)
  })

  it('reports lost subscriptions when the server assigns a new uaid', () => {
    harness.state.uaid = 'u1'
    harness.client.start()
    harness.sockets[0].open()
    hello(harness.sockets[0], 'u2')
    expect(harness.state.uaid).toBe('u2')
    expect(harness.state.lost).toBe(1)
  })

  it('does not report a loss for a first uaid', () => {
    harness.client.start()
    harness.sockets[0].open()
    hello(harness.sockets[0], 'u1')
    expect(harness.state.lost).toBe(0)
  })

  it('registers a channel and returns the endpoint', async () => {
    harness.client.start()
    const registered = harness.client.register('chan', 'KEY')
    harness.sockets[0].open()
    hello(harness.sockets[0], 'u1')
    await Promise.resolve()
    await Promise.resolve()
    expect(harness.sockets[0].sent[1]).toEqual({ messageType: 'register', channelID: 'chan', key: 'KEY' })
    harness.sockets[0].receive({ messageType: 'register', channelID: 'chan', status: 200, pushEndpoint: 'https://push/e/1' })
    await expect(registered).resolves.toBe('https://push/e/1')
  })

  it('rejects a refused registration', async () => {
    harness.client.start()
    const registered = harness.client.register('chan', null)
    harness.sockets[0].open()
    hello(harness.sockets[0], 'u1')
    await Promise.resolve()
    await Promise.resolve()
    harness.sockets[0].receive({ messageType: 'register', channelID: 'chan', status: 409 })
    await expect(registered).rejects.toThrow('refused')
  })

  it('acks a notification after handling it and ignores duplicates', async () => {
    harness.client.start()
    harness.sockets[0].open()
    hello(harness.sockets[0], 'u1')
    const message = { messageType: 'notification', channelID: 'c1', version: 'v1', data: 'AAAA', headers: { encoding: 'aes128gcm' } }
    harness.sockets[0].receive(message)
    await new Promise((resolve) => setTimeout(resolve, 0))
    harness.sockets[0].receive(message)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(harness.state.notifications).toHaveLength(1)
    expect(harness.state.notifications[0]).toMatchObject({ channelId: 'c1', version: 'v1', data: 'AAAA' })
    const acks = harness.sockets[0].sent.filter((entry) => entry.messageType === 'ack')
    expect(acks).toHaveLength(2)
    expect(acks[0]).toEqual({ messageType: 'ack', updates: [{ channelID: 'c1', version: 'v1', code: ACK_SUCCESS }] })
  })

  it('acks with a drop code when handling fails', async () => {
    harness.state.code = ACK_DROP
    harness.client.start()
    harness.sockets[0].open()
    hello(harness.sockets[0], 'u1')
    harness.sockets[0].receive({ messageType: 'notification', channelID: 'c1', version: 'v9' })
    await new Promise((resolve) => setTimeout(resolve, 0))
    const ack = harness.sockets[0].sent.find((entry) => entry.messageType === 'ack')
    expect(ack).toEqual({ messageType: 'ack', updates: [{ channelID: 'c1', version: 'v9', code: ACK_DROP }] })
  })

  it('reconnects with a growing delay after the connection closes', () => {
    harness.client.start()
    harness.sockets[0].open()
    hello(harness.sockets[0], 'u1')
    harness.sockets[0].close()
    expect(harness.client.isReady).toBe(false)
    const first = harness.timers.pending.find((entry) => entry.ms === 1000)
    expect(first).toBeDefined()
    harness.timers.run(1000)
    expect(harness.sockets).toHaveLength(2)
    harness.sockets[1].close()
    expect(harness.timers.pending.some((entry) => entry.ms === 2000)).toBe(true)
  })

  it('does not reconnect after stop', () => {
    harness.client.start()
    harness.sockets[0].open()
    harness.client.stop()
    harness.timers.run(10 * 60 * 1000)
    expect(harness.sockets).toHaveLength(1)
    return expect(harness.client.register('x', null)).rejects.toThrow()
  })

  it('reconnects at once on demand', () => {
    harness.client.start()
    harness.sockets[0].open()
    harness.client.reconnectNow()
    expect(harness.sockets).toHaveLength(2)
  })
})
