import { createHash, randomUUID } from 'node:crypto'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import type { Duplex } from 'node:stream'
import { encryptAes128gcm, fromBase64Url, toBase64Url } from '../../src/features/web-push/main/crypto'

// A local stand-in for the Mozilla autopush service: a WebSocket endpoint speaking the
// autopush protocol and an HTTP endpoint that turns a POSTed encrypted body into a notification.

export interface PushSubscriptionJson {
  endpoint: string
  keys: { p256dh: string; auth: string }
}

export interface PushServer {
  url: string
  wsUrl: string
  hellos: Array<{ uaid: string | null; channelIDs: string[] }>
  registers: string[]
  unregisters: string[]
  acks: Array<{ channelID: string; version: string; code: number }>
  send(subscription: PushSubscriptionJson, payload: Uint8Array | string, options?: { encoding?: 'aes128gcm' }): Promise<number>
  dropConnections(): void
  close(): Promise<void>
}

interface Connection {
  socket: Duplex
  uaid: string | null
}

function frame(text: string): Buffer {
  const payload = Buffer.from(text)
  let header: Buffer
  if (payload.length < 126) {
    header = Buffer.from([0x81, payload.length])
  } else if (payload.length < 65536) {
    header = Buffer.from([0x81, 126, payload.length >> 8, payload.length & 0xff])
  } else {
    header = Buffer.alloc(10)
    header[0] = 0x81
    header[1] = 127
    header.writeBigUInt64BE(BigInt(payload.length), 2)
  }
  return Buffer.concat([header, payload])
}

// Parses the masked frames of a client; returns the text messages and the rest of the buffer.
function parseFrames(buffer: Buffer): { messages: Array<{ opcode: number; text: string }>; rest: Buffer } {
  const messages: Array<{ opcode: number; text: string }> = []
  let offset = 0
  while (buffer.length - offset >= 2) {
    const opcode = buffer[offset] & 0x0f
    let length = buffer[offset + 1] & 0x7f
    let cursor = offset + 2
    if (length === 126) {
      if (buffer.length - cursor < 2) break
      length = buffer.readUInt16BE(cursor)
      cursor += 2
    } else if (length === 127) {
      if (buffer.length - cursor < 8) break
      length = Number(buffer.readBigUInt64BE(cursor))
      cursor += 8
    }
    if (buffer.length - cursor < 4 + length) break
    const mask = buffer.subarray(cursor, cursor + 4)
    cursor += 4
    const data = Buffer.alloc(length)
    for (let index = 0; index < length; index += 1) {
      data[index] = buffer[cursor + index] ^ mask[index % 4]
    }
    messages.push({ opcode, text: data.toString('utf8') })
    offset = cursor + length
  }
  return { messages, rest: buffer.subarray(offset) }
}

export async function startPushServer(): Promise<PushServer> {
  const connections = new Set<Connection>()
  const channels = new Map<string, string>()
  const hellos: PushServer['hellos'] = []
  const registers: string[] = []
  const unregisters: string[] = []
  const acks: PushServer['acks'] = []
  let origin = ''
  let counter = 0

  const sendTo = (connection: Connection, message: Record<string, unknown>): void => {
    connection.socket.write(frame(JSON.stringify(message)))
  }

  const handle = (connection: Connection, message: Record<string, unknown>): void => {
    switch (message.messageType) {
      case 'hello': {
        const uaid = typeof message.uaid === 'string' ? message.uaid : randomUUID()
        connection.uaid = uaid
        hellos.push({
          uaid: typeof message.uaid === 'string' ? message.uaid : null,
          channelIDs: Array.isArray(message.channelIDs) ? (message.channelIDs as string[]) : []
        })
        sendTo(connection, { messageType: 'hello', uaid, status: 200, use_webpush: true, broadcasts: {} })
        break
      }
      case 'register': {
        const channelID = String(message.channelID)
        registers.push(channelID)
        channels.set(channelID, connection.uaid ?? '')
        sendTo(connection, {
          messageType: 'register',
          channelID,
          status: 200,
          pushEndpoint: `${origin}/wpush/v1/${channelID}`
        })
        break
      }
      case 'unregister': {
        const channelID = String(message.channelID)
        unregisters.push(channelID)
        channels.delete(channelID)
        sendTo(connection, { messageType: 'unregister', channelID, status: 200 })
        break
      }
      case 'ack': {
        for (const update of (message.updates as Array<{ channelID: string; version: string; code: number }>) ?? []) {
          acks.push({ channelID: update.channelID, version: update.version, code: update.code })
        }
        break
      }
      default:
        break
    }
  }

  const server = http.createServer((req, res) => {
    const match = /^\/wpush\/v1\/([^/]+)$/.exec(req.url ?? '')
    if (req.method !== 'POST' || !match) {
      res.writeHead(404).end()
      return
    }
    const channelID = match[1]
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', () => {
      const uaid = channels.get(channelID)
      const target = [...connections].find((connection) => connection.uaid === uaid)
      if (!uaid || !target) {
        res.writeHead(uaid ? 202 : 410).end()
        return
      }
      counter += 1
      const body = Buffer.concat(chunks)
      sendTo(target, {
        messageType: 'notification',
        channelID,
        version: `v${counter}-${randomUUID()}`,
        ttl: 60,
        data: body.length ? toBase64Url(body) : undefined,
        headers: body.length ? { encoding: 'aes128gcm' } : undefined
      })
      res.writeHead(201).end()
    })
  })

  server.on('upgrade', (req, socket: Duplex) => {
    const key = req.headers['sec-websocket-key']
    if (typeof key !== 'string') {
      socket.destroy()
      return
    }
    const accept = createHash('sha1').update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64')
    socket.write(
      ['HTTP/1.1 101 Switching Protocols', 'Upgrade: websocket', 'Connection: Upgrade', `Sec-WebSocket-Accept: ${accept}`, '', ''].join(
        '\r\n'
      )
    )
    const connection: Connection = { socket, uaid: null }
    connections.add(connection)
    let pending: Buffer = Buffer.alloc(0)
    socket.on('data', (chunk: Buffer) => {
      pending = Buffer.concat([pending, chunk])
      const parsed = parseFrames(pending)
      pending = parsed.rest
      for (const item of parsed.messages) {
        if (item.opcode === 8) {
          socket.end()
          return
        }
        if (item.opcode !== 1) continue
        try {
          const message = JSON.parse(item.text) as Record<string, unknown>
          if (Object.keys(message).length === 0) {
            socket.write(frame('{}'))
            continue
          }
          handle(connection, message)
        } catch {
          // ignored
        }
      }
    })
    socket.on('close', () => connections.delete(connection))
    socket.on('error', () => connections.delete(connection))
  })

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
  const port = (server.address() as AddressInfo).port
  origin = `http://127.0.0.1:${port}`

  return {
    url: origin,
    wsUrl: `ws://127.0.0.1:${port}/`,
    hellos,
    registers,
    unregisters,
    acks,
    async send(subscription, payload) {
      const plaintext = typeof payload === 'string' ? Buffer.from(payload) : Buffer.from(payload)
      const body = encryptAes128gcm(plaintext, fromBase64Url(subscription.keys.p256dh), fromBase64Url(subscription.keys.auth))
      const response = await fetch(subscription.endpoint, {
        method: 'POST',
        headers: { 'content-encoding': 'aes128gcm', ttl: '60' },
        body: new Uint8Array(body)
      })
      return response.status
    },
    dropConnections() {
      for (const connection of connections) {
        connection.socket.destroy()
      }
      connections.clear()
    },
    async close() {
      for (const connection of connections) {
        connection.socket.destroy()
      }
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  }
}
