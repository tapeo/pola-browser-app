import type { Session } from 'electron'

import { isPrivateProfileId } from '@/shared/common/profiles'
import type {
  SiteSettingChoice,
  SiteSettingOptionView,
  SiteSettingRowView,
  SiteSettingSectionView,
  SiteSettingValue
} from '@/shared/common/types'
import { showMessage } from '@/shared/main/dialogs'
import type { FeatureContext } from '@/shared/main/feature'
import { t } from '@/shared/main/i18n'
import type { SiteSettingsTarget } from '@/shared/main/site-settings'

import { attachDisplayCapture } from './display-capture'
import { resolvePermissionOrigin } from './origin'
import { permissionsDriver } from './platform'
import { keysForCheck, keysForRequest, mediaSystemDevices, themeLinkFromExternalRequest } from './requests'
import {
  createDefaultPermissionRules,
  deleteDecision,
  isPermissionKey,
  migratePermissionRules,
  permissionsSchema,
  readDecision,
  removeProfileRules,
  writeDecision,
  type OriginRules,
  type PermissionDecision,
  type PermissionKey,
  type PermissionRules
} from './rules'

const ALWAYS_ALLOWED = ['fullscreen', 'pointerLock', 'clipboard-sanitized-write']
const PERMISSION_ROWS: PermissionKey[] = ['camera', 'microphone', 'notifications', 'geolocation', 'clipboard-read', 'display-capture']
const CHOICE_VALUES: SiteSettingChoice[] = ['ask', 'allow', 'block']

const PERMISSION_LABELS: Record<PermissionKey, string> = {
  camera: 'your camera',
  microphone: 'your microphone',
  notifications: 'notifications',
  geolocation: 'your location',
  'clipboard-read': 'your clipboard',
  'display-capture': 'your screen'
}

const PERMISSION_TITLES: Record<PermissionKey, string> = {
  camera: 'Camera',
  microphone: 'Microphone',
  notifications: 'Notifications',
  geolocation: 'Location',
  'clipboard-read': 'Clipboard',
  'display-capture': 'Screen sharing'
}

const CHOICE_LABELS: Record<SiteSettingChoice, string> = {
  ask: 'Ask',
  allow: 'Allow',
  block: 'Block'
}

let permissionsHandle: { get(): PermissionRules; update(fn: (draft: PermissionRules) => void): void } | null = null
let privateRules: OriginRules = {}
let eventsRef: FeatureContext['events'] | null = null
const pendingPrompts = new Map<string, Promise<boolean>>()

function storedDecision(profileId: string, origin: string, key: PermissionKey): PermissionDecision | null {
  if (isPrivateProfileId(profileId)) {
    return readDecision(privateRules, origin, key)
  }
  if (!permissionsHandle) {
    return null
  }
  return readDecision(permissionsHandle.get().rules[profileId], origin, key)
}

// The stored notifications decision for an origin, without asking the user. Private profiles read
// their in-memory rules.
export function storedNotificationDecision(profileId: string, origin: string): 'allow' | 'deny' | null {
  return storedDecision(profileId, origin, 'notifications')
}

// Tells other features that a stored decision changed, e.g. to drop a push subscription when the
// notification permission is taken back. `decision` is null when the choice went back to asking.
function announce(profileId: string, origin: string, key: PermissionKey, decision: PermissionDecision | null): void {
  eventsRef?.emit('permission.changed', { profileId, origin, key, decision })
}

function storeDecision(profileId: string, origin: string, key: PermissionKey, decision: PermissionDecision): void {
  writeStoredDecision(profileId, origin, key, decision)
  announce(profileId, origin, key, decision)
}

function writeStoredDecision(profileId: string, origin: string, key: PermissionKey, decision: PermissionDecision): void {
  if (isPrivateProfileId(profileId)) {
    writeDecision(privateRules, origin, key, decision)
    return
  }
  if (!permissionsHandle) {
    return
  }
  permissionsHandle.update((draft) => {
    if (!draft.rules[profileId]) {
      draft.rules[profileId] = {}
    }
    writeDecision(draft.rules[profileId], origin, key, decision)
  })
}

function forgetDecision(profileId: string, origin: string, key: PermissionKey): void {
  deleteStoredDecision(profileId, origin, key)
  announce(profileId, origin, key, null)
}

function deleteStoredDecision(profileId: string, origin: string, key: PermissionKey): void {
  if (isPrivateProfileId(profileId)) {
    deleteDecision(privateRules, origin, key)
    return
  }
  if (!permissionsHandle) {
    return
  }
  permissionsHandle.update((draft) => {
    const originRules = draft.rules[profileId]
    if (!originRules) {
      return
    }
    deleteDecision(originRules, origin, key)
    if (Object.keys(originRules).length === 0) {
      delete draft.rules[profileId]
    }
  })
}

function permissionLabel(keys: PermissionKey[]): string {
  const hasCamera = keys.includes('camera')
  const hasMicrophone = keys.includes('microphone')
  if (hasCamera && hasMicrophone) {
    return t('your camera and microphone')
  }
  if (keys.length === 1) {
    return t(PERMISSION_LABELS[keys[0]])
  }
  const labels = keys.map((key) => t(PERMISSION_LABELS[key]))
  return labels.join(` ${t('and')} `)
}

async function ensureSystemMediaAccess(keys: PermissionKey[]): Promise<boolean> {
  const devices = mediaSystemDevices(keys)
  if (devices.length === 0) {
    return true
  }
  return await permissionsDriver.requestSystemMediaAccess(devices)
}

async function askForPermission(profileId: string, origin: string, keys: PermissionKey[]): Promise<boolean> {
  let detail = t('Pola will remember this choice for this profile.')
  if (isPrivateProfileId(profileId)) {
    detail = t('Pola will remember this choice until you close private browsing.')
  }
  const result = await showMessage(null, {
    type: 'question',
    buttons: [t('Allow'), t('Block')],
    defaultId: 1,
    cancelId: 1,
    message: t('{origin} wants to use {permission}', { origin, permission: permissionLabel(keys) }),
    detail
  })
  const allowed = result.response === 0
  let decision: PermissionDecision = 'deny'
  if (allowed) {
    decision = 'allow'
  }
  for (const key of keys) {
    storeDecision(profileId, origin, key, decision)
  }
  return allowed
}

async function handlePermissionRequest(
  profileId: string,
  origin: string,
  keys: PermissionKey[],
  callback: (granted: boolean) => void
): Promise<void> {
  const denied = keys.some((key) => storedDecision(profileId, origin, key) === 'deny')
  if (denied) {
    callback(false)
    return
  }
  const pending = keys.filter((key) => storedDecision(profileId, origin, key) === null)
  if (pending.length === 0) {
    const systemAllowed = await ensureSystemMediaAccess(keys)
    callback(systemAllowed)
    return
  }
  const promptKey = `${profileId}|${origin}|${keys.slice().sort().join('+')}`
  const existing = pendingPrompts.get(promptKey)
  if (existing) {
    await existing.catch(() => false)
    const blocked = keys.some((key) => storedDecision(profileId, origin, key) === 'deny')
    const unresolved = keys.some((key) => storedDecision(profileId, origin, key) === null)
    if (blocked || unresolved) {
      callback(false)
      return
    }
    const systemAllowed = await ensureSystemMediaAccess(keys)
    callback(systemAllowed)
    return
  }
  const prompt = askForPermission(profileId, origin, pending)
  pendingPrompts.set(promptKey, prompt)
  let allowed = false
  try {
    allowed = await prompt
  } finally {
    pendingPrompts.delete(promptKey)
  }
  if (!allowed) {
    callback(false)
    return
  }
  const systemAllowed = await ensureSystemMediaAccess(keys)
  callback(systemAllowed)
}

function attachToSession(profileId: string, profileSession: Session, ctx: FeatureContext): void {
  profileSession.setPermissionCheckHandler((webContents, permission, requestingOrigin, details) => {
    if (ALWAYS_ALLOWED.includes(permission)) {
      return true
    }
    const keys = keysForCheck(permission, details)
    if (!keys || keys.length === 0) {
      return false
    }
    let fallbackUrl = ''
    if (webContents && !webContents.isDestroyed()) {
      fallbackUrl = webContents.getURL()
    }
    const origin = resolvePermissionOrigin(details, requestingOrigin, fallbackUrl)
    if (!origin) {
      return false
    }
    return keys.every((key) => storedDecision(profileId, origin, key) === 'allow')
  })

  profileSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    if (permission === 'openExternal') {
      const themeId = themeLinkFromExternalRequest(details)
      if (themeId) {
        void ctx.commands.execute('themes.openLink', { id: themeId }, { source: 'system' })
      }
      callback(false)
      return
    }
    if (ALWAYS_ALLOWED.includes(permission)) {
      callback(true)
      return
    }
    const keys = keysForRequest(permission, details)
    if (!keys || keys.length === 0) {
      callback(false)
      return
    }
    let fallbackUrl = ''
    if (webContents && !webContents.isDestroyed()) {
      fallbackUrl = webContents.getURL()
    }
    const origin = resolvePermissionOrigin(details, undefined, fallbackUrl)
    if (!origin) {
      callback(false)
      return
    }
    void handlePermissionRequest(profileId, origin, keys, callback)
  })

  attachDisplayCapture(ctx, profileSession)
}

function choiceFor(decision: PermissionDecision | null): SiteSettingChoice {
  if (decision === 'allow') {
    return 'allow'
  }
  if (decision === 'deny') {
    return 'block'
  }
  return 'ask'
}

function choiceOptions(): SiteSettingOptionView[] {
  return CHOICE_VALUES.map((value) => ({
    value,
    label: t(CHOICE_LABELS[value])
  }))
}

function buildSection(target: SiteSettingsTarget): SiteSettingSectionView | null {
  if (!target.origin) {
    return null
  }
  const options = choiceOptions()
  const rows: SiteSettingRowView[] = PERMISSION_ROWS.map((key) => {
    const value = choiceFor(storedDecision(target.profileId, target.origin, key))
    return {
      id: key,
      title: t(PERMISSION_TITLES[key]),
      kind: 'choice',
      value,
      options
    }
  })
  const explanation = t('Pola asks every time unless you choose Allow or Block.')
  let note = `${explanation} ${t('Applies to this site in this profile.')}`
  if (target.privateProfile) {
    note = `${explanation} ${t('Applies to this site until private browsing closes.')}`
  }
  return { id: 'permissions', title: t('Permissions'), note, rows }
}

function changePermission(target: SiteSettingsTarget, optionId: string, rawValue: SiteSettingValue): boolean {
  if (!target.origin || !isPermissionKey(optionId)) {
    return false
  }
  if (rawValue === 'ask') {
    forgetDecision(target.profileId, target.origin, optionId)
    return true
  }
  if (rawValue === 'allow') {
    storeDecision(target.profileId, target.origin, optionId, 'allow')
    return true
  }
  if (rawValue === 'block') {
    storeDecision(target.profileId, target.origin, optionId, 'deny')
    return true
  }
  return false
}

export function registerPermissions(ctx: FeatureContext): void {
  const handle = ctx.store.register<PermissionRules>('permissions', {
    version: 2,
    schema: permissionsSchema,
    createDefault: createDefaultPermissionRules,
    migrate: migratePermissionRules
  })
  permissionsHandle = handle
  eventsRef = ctx.events
  ctx.siteSettings.register('permissions', {
    section: buildSection,
    change: changePermission
  })
  ctx.events.on('profile.session-created', (payload) => {
    const data = payload as { profileId: string; session: Session }
    attachToSession(data.profileId, data.session, ctx)
  })
  ctx.events.on('profile.deleted', (payload) => {
    const data = payload as { profileId: string }
    permissionsHandle?.update((draft) => removeProfileRules(draft, data.profileId))
  })
  ctx.events.on('profile.session-ended', (payload) => {
    const data = payload as { profileId?: string }
    if (isPrivateProfileId(data.profileId)) {
      privateRules = {}
    }
  })
}
