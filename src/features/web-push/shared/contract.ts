import { z } from 'zod'

export * from './channels'

export const MAX_PAYLOAD_BYTES = 4096 + 1024

export const subscribeRequestSchema = z.object({
  scope: z.string().min(1).max(2048),
  userVisibleOnly: z.boolean(),
  applicationServerKey: z.string().max(200).nullable()
})
export type SubscribeRequest = z.infer<typeof subscribeRequestSchema>

export const scopeRequestSchema = z.object({ scope: z.string().min(1).max(2048) })
export type ScopeRequest = z.infer<typeof scopeRequestSchema>

// What a page or worker needs to rebuild a PushSubscription.
export interface PushSubscriptionData {
  endpoint: string
  p256dh: string
  auth: string
  applicationServerKey: string | null
}

export type PushPermissionState = 'granted' | 'denied' | 'prompt'

export type SubscribeResult =
  | { ok: true; subscription: PushSubscriptionData }
  | { ok: false; error: 'permission-denied' | 'not-supported' | 'unavailable' | 'invalid' }

export const notificationActionSchema = z.object({
  action: z.string().max(200),
  title: z.string().max(200),
  icon: z.string().max(2048).optional()
})

// Notification options, reduced to what can cross the process boundary.
export const notificationOptionsSchema = z.object({
  body: z.string().max(4000).default(''),
  tag: z.string().max(200).default(''),
  icon: z.string().max(2048).default(''),
  badge: z.string().max(2048).default(''),
  image: z.string().max(2048).default(''),
  silent: z.boolean().nullable().default(null),
  requireInteraction: z.boolean().default(false),
  renotify: z.boolean().default(false),
  dir: z.string().max(10).default('auto'),
  lang: z.string().max(100).default(''),
  timestamp: z.number().default(0),
  // JSON text of the page's `data`, restored for notificationclick.
  data: z.string().max(65536).nullable().default(null),
  actions: z.array(notificationActionSchema).max(10).default([])
})
export type PushNotificationOptions = z.infer<typeof notificationOptionsSchema>

export const showRequestSchema = z.object({
  title: z.string().max(1000),
  options: notificationOptionsSchema,
  // The registration scope; a service worker's own scope is used instead of this value.
  scope: z.string().max(2048).default('')
})

export const idRequestSchema = z.object({ id: z.string().min(1).max(100) })

export const getNotificationsRequestSchema = z.object({
  tag: z.string().max(200).default(''),
  scope: z.string().max(2048).default('')
})

export const badgeRequestSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('set'), count: z.number().int().min(0).max(99999).nullable() }),
  z.object({ kind: z.literal('clear') })
])
export type BadgeRequest = z.infer<typeof badgeRequestSchema>

export const urlRequestSchema = z.object({ url: z.string().min(1).max(8192) })

export const workerDoneSchema = z.object({
  id: z.string().min(1).max(100),
  ok: z.boolean()
})

export interface ShownNotificationData {
  id: string
  title: string
  options: PushNotificationOptions
}

export type WorkerEvent =
  | { id: string; type: 'push'; data: Uint8Array | null }
  | { id: string; type: 'notificationclick'; notification: ShownNotificationData; action: string }
  | { id: string; type: 'notificationclose'; notification: ShownNotificationData }
  | { id: string; type: 'pushsubscriptionchange' }
