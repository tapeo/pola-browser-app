import { z } from 'zod'

export const PERMISSION_KEYS = ['camera', 'microphone', 'notifications', 'geolocation', 'clipboard-read', 'display-capture'] as const

export type PermissionKey = (typeof PERMISSION_KEYS)[number]
export type PermissionDecision = 'allow' | 'deny'
export type OriginRules = Record<string, Record<string, PermissionDecision>>

export interface PermissionRules {
  rules: Record<string, OriginRules>
}

export const permissionsSchema = z.object({
  rules: z.record(z.string(), z.record(z.string(), z.record(z.string(), z.enum(['allow', 'deny']))))
})

export function isPermissionKey(value: string): value is PermissionKey {
  return (PERMISSION_KEYS as readonly string[]).includes(value)
}

export function createDefaultPermissionRules(): PermissionRules {
  return { rules: {} }
}

export function readDecision(originRules: OriginRules | undefined, origin: string, key: string): PermissionDecision | null {
  if (!originRules) {
    return null
  }
  const rules = originRules[origin]
  if (!rules) {
    return null
  }
  return rules[key] ?? null
}

export function writeDecision(originRules: OriginRules, origin: string, key: string, decision: PermissionDecision): void {
  if (!originRules[origin]) {
    originRules[origin] = {}
  }
  originRules[origin][key] = decision
}

export function deleteDecision(originRules: OriginRules, origin: string, key: string): void {
  const rules = originRules[origin]
  if (!rules) {
    return
  }
  delete rules[key]
  if (Object.keys(rules).length === 0) {
    delete originRules[origin]
  }
}

export function removeProfileRules(state: PermissionRules, profileId: string): void {
  delete state.rules[profileId]
}

function migrateOriginRules(byOrigin: Record<string, Record<string, PermissionDecision>>): void {
  for (const rules of Object.values(byOrigin)) {
    if (!rules || typeof rules !== 'object') {
      continue
    }
    const legacy = rules.media
    if (legacy !== 'allow' && legacy !== 'deny') {
      continue
    }
    rules.camera = legacy
    rules.microphone = legacy
    delete rules.media
  }
}

export function migratePermissionRules(version: number, data: unknown): unknown {
  if (version >= 2) {
    return data
  }
  if (!data || typeof data !== 'object') {
    return data
  }
  const next = structuredClone(data) as { rules?: Record<string, Record<string, Record<string, PermissionDecision>>> }
  if (!next.rules || typeof next.rules !== 'object') {
    return next
  }
  for (const byOrigin of Object.values(next.rules)) {
    if (!byOrigin || typeof byOrigin !== 'object') {
      continue
    }
    migrateOriginRules(byOrigin)
  }
  return next
}
