// Client for the Mozilla autopush WebSocket protocol (https://autopush.readthedocs.io), the push
// service behind Web Push. One client serves one profile.

export interface SocketLike {
  readonly readyState: number
  send(data: string): void
  close(code?: number, reason?: string): void
  addEventListener(type: 'open' | 'message' | 'close' | 'error', listener: (event: never) => void): void
}

export type SocketFactory = (url: string) => SocketLike

export interface PushNotificationMessage {
  channelId: string
  version: string
  data: string | null
  headers: { encoding?: string; encryption?: string; crypto_key?: string } | undefined
}

export const ACK_SUCCESS = 100
export const ACK_DROP = 101

export interface AutopushOptions {
  url: string
  createSocket: SocketFactory
  getUaid(): string | null
  setUaid(uaid: string): void
  // Channels this client should hold, sent with `hello`.
  getChannels(): string[]
  // The server did not know the stored uaid: every subscription it held is gone.
  onSubscriptionsLost(): void
  // Returns the ack code once the message has been handled.
  onNotification(message: PushNotificationMessage): Promise<number>
  timers?: {
    setTimeout(callback: () => void, ms: number): unknown
    clearTimeout(handle: unknown): void
  }
  requestTimeoutMs?: number
  pingIntervalMs?: number
  maxBackoffMs?: number
}

interface Pending {
  resolve(value: string): void
  reject(error: Error): void
  timer: unknown
}

const OPEN = 1
const SEEN_VERSIONS = 32

export class AutopushClient {
  private socket: SocketLike | null = null
  private ready = false
  private stopped = true
  private attempt = 0
  private reconnectTimer: unknown = null
  private pingTimer: unknown = null
  private waiting: (() => void)[] = []
  private registers = new Map<string, Pending>()
  private unregisters = new Map<string, Pending>()
  private seen = new Map<string, string[]>()
  private readonly timers: NonNullable<AutopushOptions['timers']>

  constructor(private readonly options: AutopushOptions) {
    this.timers = options.timers ?? {
      setTimeout: (callback, ms) => setTimeout(callback, ms),
      clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>)
    }
  }

  get isReady(): boolean {
    return this.ready
  }

  start(): void {
    if (!this.stopped) {
      return
    }
    this.stopped = false
    this.attempt = 0
    this.connect()
  }

  stop(): void {
    this.stopped = true
    this.clearTimers()
    this.failAll(new Error('Push connection closed'))
    this.dropSocket()
  }

  // Reconnects now, for example after the computer wakes up or the network changes.
  reconnectNow(): void {
    if (this.stopped) {
      return
    }
    this.clearTimers()
    this.dropSocket()
    this.attempt = 0
    this.connect()
  }

  async register(channelId: string, applicationServerKey: string | null): Promise<string> {
    await this.untilReady()
    return this.request(this.registers, channelId, () => {
      const message: Record<string, unknown> = { messageType: 'register', channelID: channelId }
      if (applicationServerKey) {
        message.key = applicationServerKey
      }
      this.send(message)
    })
  }

  async unregister(channelId: string): Promise<void> {
    await this.untilReady()
    await this.request(this.unregisters, channelId, () => {
      this.send({ messageType: 'unregister', channelID: channelId, code: 200 })
    })
  }

  private untilReady(): Promise<void> {
    if (this.stopped) {
      return Promise.reject(new Error('Push connection closed'))
    }
    if (this.ready) {
      return Promise.resolve()
    }
    return new Promise((resolve, reject) => {
      const timer = this.timers.setTimeout(() => {
        this.waiting = this.waiting.filter((entry) => entry !== release)
        reject(new Error('Push service not reachable'))
      }, this.options.requestTimeoutMs ?? 15000)
      const release = (): void => {
        this.timers.clearTimeout(timer)
        resolve()
      }
      this.waiting.push(release)
    })
  }

  private request(map: Map<string, Pending>, channelId: string, send: () => void): Promise<string> {
    return new Promise((resolve, reject) => {
      const previous = map.get(channelId)
      if (previous) {
        this.timers.clearTimeout(previous.timer)
        previous.reject(new Error('Superseded'))
      }
      const timer = this.timers.setTimeout(() => {
        map.delete(channelId)
        reject(new Error('Push service did not answer'))
      }, this.options.requestTimeoutMs ?? 15000)
      map.set(channelId, { resolve, reject, timer })
      try {
        send()
      } catch (error) {
        this.timers.clearTimeout(timer)
        map.delete(channelId)
        reject(error instanceof Error ? error : new Error(String(error)))
      }
    })
  }

  private connect(): void {
    if (this.stopped) {
      return
    }
    let socket: SocketLike
    try {
      socket = this.options.createSocket(this.options.url)
    } catch {
      this.scheduleReconnect()
      return
    }
    this.socket = socket
    socket.addEventListener('open', () => {
      if (this.socket !== socket) {
        return
      }
      const hello: Record<string, unknown> = {
        messageType: 'hello',
        use_webpush: true,
        channelIDs: this.options.getChannels(),
        broadcasts: {}
      }
      const uaid = this.options.getUaid()
      if (uaid) {
        hello.uaid = uaid
      }
      this.send(hello)
    })
    socket.addEventListener('message', (event: never) => {
      if (this.socket !== socket) {
        return
      }
      const data = (event as { data: unknown }).data
      this.handleText(typeof data === 'string' ? data : String(data))
    })
    const closed = (): void => {
      if (this.socket !== socket) {
        return
      }
      this.socket = null
      this.ready = false
      this.clearPing()
      this.failAll(new Error('Push connection lost'))
      this.scheduleReconnect()
    }
    socket.addEventListener('close', closed)
    socket.addEventListener('error', closed)
  }

  private dropSocket(): void {
    const socket = this.socket
    this.socket = null
    this.ready = false
    if (socket) {
      try {
        socket.close()
      } catch {
        // already closed
      }
    }
  }

  private scheduleReconnect(): void {
    if (this.stopped || this.reconnectTimer !== null) {
      return
    }
    const max = this.options.maxBackoffMs ?? 5 * 60 * 1000
    const delay = Math.min(max, 1000 * 2 ** Math.min(this.attempt, 10))
    this.attempt += 1
    this.reconnectTimer = this.timers.setTimeout(() => {
      this.reconnectTimer = null
      this.connect()
    }, delay)
  }

  private clearTimers(): void {
    if (this.reconnectTimer !== null) {
      this.timers.clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    this.clearPing()
  }

  private clearPing(): void {
    if (this.pingTimer !== null) {
      this.timers.clearTimeout(this.pingTimer)
      this.pingTimer = null
    }
  }

  private schedulePing(): void {
    this.clearPing()
    this.pingTimer = this.timers.setTimeout(() => {
      this.pingTimer = null
      if (this.socket && this.socket.readyState === OPEN) {
        try {
          this.socket.send('{}')
        } catch {
          // the close handler reconnects
        }
        this.schedulePing()
      }
    }, this.options.pingIntervalMs ?? 5 * 60 * 1000)
  }

  private failAll(error: Error): void {
    for (const map of [this.registers, this.unregisters]) {
      for (const pending of map.values()) {
        this.timers.clearTimeout(pending.timer)
        pending.reject(error)
      }
      map.clear()
    }
  }

  private send(message: unknown): void {
    if (!this.socket || this.socket.readyState !== OPEN) {
      throw new Error('Push connection not open')
    }
    this.socket.send(JSON.stringify(message))
  }

  private handleText(text: string): void {
    let message: Record<string, unknown>
    try {
      const parsed: unknown = JSON.parse(text)
      if (!parsed || typeof parsed !== 'object') {
        return
      }
      message = parsed as Record<string, unknown>
    } catch {
      return
    }
    switch (message.messageType) {
      case 'hello':
        this.handleHello(message)
        break
      case 'register':
        this.handleReply(this.registers, message, (reply) => {
          if (typeof reply.pushEndpoint === 'string') {
            return reply.pushEndpoint
          }
          return null
        })
        break
      case 'unregister':
        this.handleReply(this.unregisters, message, () => '')
        break
      case 'notification':
        void this.handleNotification(message)
        break
      default:
        break
    }
  }

  private handleHello(message: Record<string, unknown>): void {
    if (message.status !== undefined && message.status !== 200) {
      this.reconnectNow()
      return
    }
    const uaid = typeof message.uaid === 'string' ? message.uaid : null
    if (!uaid) {
      return
    }
    const previous = this.options.getUaid()
    this.options.setUaid(uaid)
    if (previous && previous !== uaid) {
      this.options.onSubscriptionsLost()
    }
    this.ready = true
    this.attempt = 0
    this.schedulePing()
    const waiting = this.waiting
    this.waiting = []
    for (const release of waiting) {
      release()
    }
  }

  private handleReply(
    map: Map<string, Pending>,
    message: Record<string, unknown>,
    read: (message: Record<string, unknown>) => string | null
  ): void {
    const channelId = typeof message.channelID === 'string' ? message.channelID : ''
    const pending = map.get(channelId)
    if (!pending) {
      return
    }
    map.delete(channelId)
    this.timers.clearTimeout(pending.timer)
    const value = message.status === 200 ? read(message) : null
    if (value === null) {
      pending.reject(new Error(`Push service refused the request (${String(message.status)})`))
      return
    }
    pending.resolve(value)
  }

  private async handleNotification(message: Record<string, unknown>): Promise<void> {
    const channelId = typeof message.channelID === 'string' ? message.channelID : ''
    const version = typeof message.version === 'string' ? message.version : ''
    if (!channelId || !version) {
      return
    }
    const seen = this.seen.get(channelId) ?? []
    let code = ACK_SUCCESS
    if (!seen.includes(version)) {
      seen.push(version)
      if (seen.length > SEEN_VERSIONS) {
        seen.shift()
      }
      this.seen.set(channelId, seen)
      let headers: PushNotificationMessage['headers']
      if (message.headers && typeof message.headers === 'object') {
        headers = message.headers as PushNotificationMessage['headers']
      }
      try {
        code = await this.options.onNotification({
          channelId,
          version,
          data: typeof message.data === 'string' ? message.data : null,
          headers
        })
      } catch {
        code = ACK_DROP
      }
    }
    try {
      this.send({ messageType: 'ack', updates: [{ channelID: channelId, version, code }] })
    } catch {
      // The server redelivers after reconnecting.
    }
  }
}
