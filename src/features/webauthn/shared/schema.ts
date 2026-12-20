import { z } from 'zod'

const base64Url = /^[A-Za-z0-9_-]+$/

const descriptorSchema = z.object({
  id: z.string().regex(base64Url),
  transports: z.array(z.string()).optional()
})

const userSchema = z.object({
  id: z.string().regex(base64Url),
  name: z.string(),
  displayName: z.string()
})

const extensionsSchema = z.object({
  largeBlob: z
    .object({
      read: z.boolean().optional(),
      write: z.string().regex(base64Url).optional(),
      support: z.boolean().optional()
    })
    .optional(),
  credProps: z.boolean().optional()
})

const publicKeySchema = z.object({
  rpId: z.string().optional(),
  challenge: z.string().regex(base64Url),
  allowCredentials: z.array(descriptorSchema).optional(),
  excludeCredentials: z.array(descriptorSchema).optional(),
  user: userSchema.optional(),
  extensions: extensionsSchema.optional(),
  userVerification: z.enum(['required', 'preferred', 'discouraged']).optional(),
  attestation: z.enum(['none', 'direct', 'indirect', 'enterprise']).optional(),
  authenticatorAttachment: z.enum(['platform', 'cross-platform']).optional(),
  hints: z.array(z.string()).optional()
})

export const webAuthnPerformSchema = z.object({
  id: z.string().min(1),
  op: z.enum(['get', 'create']),
  publicKey: publicKeySchema
})
