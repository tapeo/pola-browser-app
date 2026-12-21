import { z } from 'zod'
import type { SyncAccountStored, SyncSettings } from './types'

export const SYNC_FORMAT = 'pola-sync'
export const SYNC_FORMAT_VERSION = 1
export const SYNC_CONTAINER_VERSION = 2
export const ENCRYPTION_VERSION = 1
export const MAX_COMPRESSED_BYTES = 5 * 1024 * 1024
export const MAX_UNCOMPRESSED_BYTES = 20 * 1024 * 1024
export const DRIVE_FOLDER_NAME = 'Pola'
export const DRIVE_FILE_NAME = 'pola-sync.json.gz'
export const DRIVE_MIME = 'application/gzip'

export interface ScryptParams {
  N: number
  r: number
  p: number
  keyLength: 32
}

export const DEFAULT_SCRYPT_PARAMS: ScryptParams = {
  N: 32768,
  r: 8,
  p: 1,
  keyLength: 32
}

export const SALT_BYTES = 16
export const IV_BYTES = 12
export const AUTH_TAG_BYTES = 16

export const syncSettingsSchema: z.ZodType<SyncSettings> = z.object({
  enabled: z.boolean(),
  driveFolderId: z.string().nullable(),
  driveFileId: z.string().nullable(),
  lastKnownRemoteModifiedAt: z.number().nullable(),
  lastKnownRemoteHash: z.string().nullable(),
  lastLocalHash: z.string().nullable(),
  deviceId: z.string(),
  deviceName: z.string(),
  pendingApply: z.boolean(),
  pendingRemoteModifiedAt: z.number().nullable(),
  pendingRemoteHash: z.string().nullable(),
  lastSyncAt: z.number().nullable(),
  lastSyncDeviceName: z.string().nullable(),
  passphrase: z.string().nullable().optional()
})

export const syncAccountSchema: z.ZodType<SyncAccountStored> = z.object({
  tokens: z.string().nullable(),
  name: z.string(),
  email: z.string(),
  picture: z.string()
})

const sliceEntrySchema = z.object({
  v: z.number().int().min(1),
  data: z.unknown()
})

export const syncFilesSchema = z.object({
  themes: z.record(z.string(), z.string()),
  keybindings: z.string().nullable()
})

export const syncEnvelopeSchema = z.object({
  format: z.literal(SYNC_FORMAT),
  formatVersion: z.literal(SYNC_FORMAT_VERSION),
  generatedAt: z.string(),
  deviceId: z.string(),
  deviceName: z.string(),
  appVersion: z.string(),
  contentHash: z.string(),
  slices: z.record(z.string(), sliceEntrySchema),
  files: syncFilesSchema
})

function isPowerOfTwo(value: number): boolean {
  return value > 1 && (value & (value - 1)) === 0
}

const scryptParamsSchema = z
  .object({
    N: z.number().int().min(1024).max(1 << 20).refine(isPowerOfTwo),
    r: z.number().int().min(1).max(32),
    p: z.number().int().min(1).max(16),
    keyLength: z.literal(32)
  })
  .refine((params) => {
    return 128 * params.N * params.r <= 128 * 1024 * 1024
  })

const base64Field = z
  .string()
  .min(1)
  .max(MAX_UNCOMPRESSED_BYTES * 2)
  .regex(/^[A-Za-z0-9+/]+={0,2}$/)

export const encryptedEnvelopeSchema = z.object({
  format: z.literal(SYNC_FORMAT),
  formatVersion: z.literal(SYNC_CONTAINER_VERSION),
  encryption: z.object({
    version: z.literal(ENCRYPTION_VERSION),
    algorithm: z.literal('aes-256-gcm'),
    kdf: z.literal('scrypt'),
    kdfParams: scryptParamsSchema,
    salt: base64Field,
    iv: base64Field,
    tag: base64Field
  }),
  ciphertext: base64Field
})

export type EncryptedEnvelope = z.infer<typeof encryptedEnvelopeSchema>
