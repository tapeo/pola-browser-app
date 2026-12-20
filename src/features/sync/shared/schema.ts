import { z } from 'zod'
import type { SyncAccountStored, SyncSettings } from './types'

export const SYNC_FORMAT = 'pola-sync'
export const SYNC_FORMAT_VERSION = 1
export const MAX_COMPRESSED_BYTES = 5 * 1024 * 1024
export const MAX_UNCOMPRESSED_BYTES = 20 * 1024 * 1024
export const DRIVE_FOLDER_NAME = 'Pola'
export const DRIVE_FILE_NAME = 'pola-sync.json.gz'
export const DRIVE_MIME = 'application/gzip'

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
  lastSyncDeviceName: z.string().nullable()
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
