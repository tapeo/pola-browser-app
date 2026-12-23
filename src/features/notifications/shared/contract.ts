import { z } from 'zod'

export const BADGE_CHANNEL = 'pola:notifications:badge'
export const MAX_BADGE_COUNT = 99999

// A page-level badge request, as sent by the preload shim. `count` is a positive number, 0 to
// clear, or null for the "dot" form of `setAppBadge()`.
export const badgeMessageSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('set'), count: z.number().int().min(0).max(MAX_BADGE_COUNT).nullable() }),
  z.object({ kind: z.literal('clear') })
])

export type BadgeMessage = z.infer<typeof badgeMessageSchema>

export const NOTIFICATION_CHANNEL = 'pola:notifications:event'
export const PERMISSION_STATE_CHANNEL = 'pola:notifications:permission-state'

// A page showed a notification, or the user clicked one. The main process never trusts `shown`
// on its own: it checks the stored permission for the sender's origin.
export const notificationEventSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('shown'), tag: z.string().max(200) }),
  z.object({ kind: z.literal('click') })
])

export type NotificationEvent = z.infer<typeof notificationEventSchema>

// What the stored decision says about notifications for the page's origin. `ask` is the default.
export type NotificationPermissionState = 'ask' | 'allow' | 'deny' | 'unknown'
