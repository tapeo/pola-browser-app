import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { writeFileAtomicSync } from '@/shared/main/fs-atomic'

const recordSchema = z.object({
  channelId: z.string(),
  profileId: z.string(),
  scope: z.string(),
  origin: z.string(),
  endpoint: z.string(),
  applicationServerKey: z.string().nullable(),
  publicKey: z.string(),
  // Private key and authentication secret, encrypted with the OS keychain when there is one.
  secret: z.string(),
  createdAt: z.number()
})

const fileSchema = z.object({
  version: z.literal(1),
  servers: z.record(z.string(), z.object({ url: z.string(), uaid: z.string() })),
  subscriptions: z.array(recordSchema)
})

export type StoredSubscription = z.infer<typeof recordSchema>

export interface SecretCodec {
  encrypt(plain: string): string
  decrypt(blob: string): string | null
}

// Subscriptions and their keys. A separate file, never synced: the keys belong to this device.
export class PushStore {
  private servers: Record<string, { url: string; uaid: string }> = {}
  private subscriptions: StoredSubscription[] = []

  constructor(
    private readonly file: string,
    private readonly codec: SecretCodec
  ) {}

  load(): void {
    this.servers = {}
    this.subscriptions = []
    let raw: string
    try {
      raw = fs.readFileSync(this.file, 'utf8')
    } catch {
      return
    }
    try {
      const parsed = fileSchema.parse(JSON.parse(raw))
      this.servers = parsed.servers
      // A record whose keys cannot be decrypted (another keychain, another user) is useless.
      this.subscriptions = parsed.subscriptions.filter((record) => this.codec.decrypt(record.secret) !== null)
    } catch {
      this.servers = {}
      this.subscriptions = []
    }
  }

  private save(): void {
    fs.mkdirSync(path.dirname(this.file), { recursive: true })
    writeFileAtomicSync(
      this.file,
      JSON.stringify({ version: 1, servers: this.servers, subscriptions: this.subscriptions })
    )
    try {
      fs.chmodSync(this.file, 0o600)
    } catch {
      // not supported on this file system
    }
  }

  list(): StoredSubscription[] {
    return [...this.subscriptions]
  }

  forProfile(profileId: string): StoredSubscription[] {
    return this.subscriptions.filter((record) => record.profileId === profileId)
  }

  profileIds(): string[] {
    return [...new Set(this.subscriptions.map((record) => record.profileId))]
  }

  find(profileId: string, scope: string): StoredSubscription | null {
    return this.subscriptions.find((record) => record.profileId === profileId && record.scope === scope) ?? null
  }

  findChannel(profileId: string, channelId: string): StoredSubscription | null {
    return this.subscriptions.find((record) => record.profileId === profileId && record.channelId === channelId) ?? null
  }

  upsert(record: StoredSubscription): void {
    this.subscriptions = this.subscriptions.filter(
      (item) => !(item.profileId === record.profileId && item.scope === record.scope)
    )
    this.subscriptions.push(record)
    this.save()
  }

  remove(profileId: string, channelId: string): void {
    this.subscriptions = this.subscriptions.filter(
      (item) => !(item.profileId === profileId && item.channelId === channelId)
    )
    this.save()
  }

  removeProfile(profileId: string): void {
    this.subscriptions = this.subscriptions.filter((item) => item.profileId !== profileId)
    delete this.servers[profileId]
    this.save()
  }

  // Drops everything a profile held, keeping the file in step with the server's view.
  clearSubscriptions(profileId: string): void {
    this.subscriptions = this.subscriptions.filter((item) => item.profileId !== profileId)
    this.save()
  }

  uaid(profileId: string, serverUrl: string): string | null {
    const server = this.servers[profileId]
    if (!server || server.url !== serverUrl) {
      return null
    }
    return server.uaid
  }

  setUaid(profileId: string, serverUrl: string, uaid: string): void {
    this.servers[profileId] = { url: serverUrl, uaid }
    this.save()
  }

  seal(secret: { privateKey: string; auth: string }): string {
    return this.codec.encrypt(JSON.stringify(secret))
  }

  open(record: StoredSubscription): { privateKey: string; auth: string } | null {
    const plain = this.codec.decrypt(record.secret)
    if (plain === null) {
      return null
    }
    try {
      const parsed = z.object({ privateKey: z.string(), auth: z.string() }).parse(JSON.parse(plain))
      return parsed
    } catch {
      return null
    }
  }
}
