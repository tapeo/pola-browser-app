import { dialog } from 'electron'
import { z } from 'zod'
import { isPrivateProfileId } from '@/shared/common/profiles'
import { permissionsDriver } from './platform'
import { t } from '@/shared/main/i18n'
import type { Session } from 'electron'
import type { FeatureContext } from '@/shared/main/feature'

export type PermissionDecision = 'allow' | 'deny'

interface PermissionRules {
  rules: Record<string, Record<string, Record<string, PermissionDecision>>>
}

const permissionsSchema = z.object({
  rules: z.record(z.string(), z.record(z.string(), z.record(z.string(), z.enum(['allow', 'deny']))))
})

const ASK_PERMISSIONS = ['notifications', 'media', 'geolocation', 'clipboard-read']
const ALWAYS_ALLOWED = ['fullscreen', 'pointerLock', 'clipboard-sanitized-write']

let permissionsHandle: { get(): PermissionRules; update(fn: (draft: PermissionRules) => void): void } | null = null
let privateRules: Record<string, Record<string, PermissionDecision>> = {}

const PERMISSION_LABELS: Record<string, string> = {
  notifications: 'notifications',
  media: 'your camera and microphone',
  geolocation: 'your location',
  'clipboard-read': 'your clipboard'
}

function originOf(url: string): string {
  try {
    return new URL(url).origin
  } catch {
    return url
  }
}

function storedDecision(profileId: string, origin: string, permission: string): PermissionDecision | null {
  if (isPrivateProfileId(profileId)) {
    return privateRules[origin]?.[permission] ?? null
  }
  if (!permissionsHandle) {
    return null
  }
  const rules = permissionsHandle.get().rules
  const byOrigin = rules[profileId]
  if (!byOrigin) {
    return null
  }
  const byPermission = byOrigin[origin]
  if (!byPermission) {
    return null
  }
  return byPermission[permission] ?? null
}

function storeDecision(profileId: string, origin: string, permission: string, decision: PermissionDecision): void {
  if (isPrivateProfileId(profileId)) {
    if (!privateRules[origin]) {
      privateRules[origin] = {}
    }
    privateRules[origin][permission] = decision
    return
  }
  if (!permissionsHandle) {
    return
  }
  permissionsHandle.update((draft) => {
    if (!draft.rules[profileId]) {
      draft.rules[profileId] = {}
    }
    if (!draft.rules[profileId][origin]) {
      draft.rules[profileId][origin] = {}
    }
    draft.rules[profileId][origin][permission] = decision
  })
}

function requestSystemMediaAccess(permission: string): Promise<boolean> {
  return permissionsDriver.requestSystemMediaAccess(permission)
}

function attachToSession(profileId: string, profileSession: Session): void {
  profileSession.setPermissionCheckHandler((_webContents, permission, requestingOrigin) => {
    if (ALWAYS_ALLOWED.includes(permission)) {
      return true
    }
    if (!ASK_PERMISSIONS.includes(permission)) {
      return false
    }
    const origin = originOf(requestingOrigin)
    return storedDecision(profileId, origin, permission) === 'allow'
  })

  profileSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    if (ALWAYS_ALLOWED.includes(permission)) {
      callback(true)
      return
    }
    if (!ASK_PERMISSIONS.includes(permission)) {
      callback(false)
      return
    }
    const origin = originOf(details.requestingUrl || webContents.getURL())
    const saved = storedDecision(profileId, origin, permission)
    if (saved) {
      callback(saved === 'allow')
      return
    }
    let label = t(PERMISSION_LABELS[permission] ?? permission)
    const mediaTypes: string[] = []
    if ('mediaTypes' in details && Array.isArray(details.mediaTypes)) {
      for (const item of details.mediaTypes) {
        mediaTypes.push(String(item))
      }
    }
    if (permission === 'media' && mediaTypes.length > 0) {
      const names: string[] = []
      if (mediaTypes.includes('video')) {
        names.push(t('your camera'))
      }
      if (mediaTypes.includes('audio')) {
        names.push(t('your microphone'))
      }
      if (names.length > 0) {
        label = names.join(` ${t('and')} `)
      }
    }
    void (async () => {
      let detail = t('Pola will remember this choice for this profile.')
      if (isPrivateProfileId(profileId)) {
        detail = t('Pola will remember this choice until you close private browsing.')
      }
      const result = await dialog.showMessageBox({
        type: 'question',
        buttons: [t('Allow'), t('Block')],
        defaultId: 1,
        cancelId: 1,
        message: t('{origin} wants to use {permission}', { origin, permission: label }),
        detail
      })
      const allowed = result.response === 0
      if (allowed && permission === 'media') {
        const systemAllowed = await requestSystemMediaAccess(permission)
        if (!systemAllowed) {
          callback(false)
          return
        }
      }
      storeDecision(profileId, origin, permission, allowed ? 'allow' : 'deny')
      callback(allowed)
    })()
  })
}

export function registerPermissions(ctx: FeatureContext): void {
  const handle = ctx.store.register<PermissionRules>('permissions', {
    version: 1,
    schema: permissionsSchema,
    createDefault: () => ({ rules: {} })
  })
  permissionsHandle = handle
  ctx.events.on('profile.session-created', (payload) => {
    const data = payload as { profileId: string; session: Session }
    attachToSession(data.profileId, data.session)
  })
  ctx.events.on('profile.deleted', (payload) => {
    const data = payload as { profileId: string }
    permissionsHandle?.update((draft) => {
      delete draft.rules[data.profileId]
    })
  })
  ctx.events.on('profile.session-ended', (payload) => {
    const data = payload as { profileId?: string }
    if (isPrivateProfileId(data.profileId)) {
      privateRules = {}
    }
  })
}

export function hasStoredPermission(profileId: string, origin: string, permission: string): boolean {
  return storedDecision(profileId, origin, permission) !== null
}
