import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { z } from 'zod'
import type { PasswordVaultData } from '../shared/types'

const FORMAT = 'pola-passwords'
const VERSION = 1
const AAD = Buffer.from(`${FORMAT}:v${VERSION}`)

const fileSchema = z.object({
  format: z.literal(FORMAT),
  version: z.literal(VERSION),
  key: z.string().min(1),
  iv: z.string().min(1),
  tag: z.string().min(1),
  data: z.string()
})

const entrySchema = z.object({
  id: z.string().min(1),
  site: z.string(),
  url: z.string(),
  username: z.string(),
  password: z.string(),
  profileId: z.string().nullable(),
  secured: z.boolean(),
  createdAt: z.number(),
  updatedAt: z.number(),
  lastUsedAt: z.number()
})

const dataSchema = z.object({
  version: z.literal(VERSION),
  entries: z.array(entrySchema),
  blockedSites: z.array(z.string())
})


export interface VaultFile {
  key: string
  iv: string
  tag: string
  data: string
}

export function randomVaultKey(): Buffer {
  return randomBytes(32)
}

export function randomVaultId(): string {
  return randomBytes(12).toString('hex')
}

export function parseVaultFile(text: string): VaultFile | null {
  if (!text) {
    return null
  }
  let raw: unknown
  try {
    raw = JSON.parse(text) as unknown
  } catch {
    return null
  }
  const parsed = fileSchema.safeParse(raw)
  if (!parsed.success) {
    return null
  }
  return { key: parsed.data.key, iv: parsed.data.iv, tag: parsed.data.tag, data: parsed.data.data }
}

export function formatVaultFile(file: VaultFile): string {
  return JSON.stringify({
    format: FORMAT,
    version: VERSION,
    key: file.key,
    iv: file.iv,
    tag: file.tag,
    data: file.data
  })
}

export function encryptVaultData(key: Buffer, data: PasswordVaultData): { iv: string; tag: string; data: string } {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(AAD)
  const plaintext = JSON.stringify({
    version: VERSION,
    entries: data.entries,
    blockedSites: data.blockedSites
  })
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  return {
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    data: encrypted.toString('base64')
  }
}

export function decryptVaultData(key: Buffer, payload: { iv: string; tag: string; data: string }): PasswordVaultData | null {
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(payload.iv, 'base64'))
    decipher.setAAD(AAD)
    decipher.setAuthTag(Buffer.from(payload.tag, 'base64'))
    const plain = Buffer.concat([decipher.update(Buffer.from(payload.data, 'base64')), decipher.final()])
    const parsed: unknown = JSON.parse(plain.toString('utf8'))
    const result = dataSchema.safeParse(parsed)
    if (!result.success) {
      return null
    }
    return { entries: result.data.entries, blockedSites: result.data.blockedSites }
  } catch {
    return null
  }
}
