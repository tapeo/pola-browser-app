import { t } from '@/shared/main/i18n'
import fs from 'node:fs'
import { release } from 'node:os'
import path from 'node:path'
import { app, ipcMain, session } from 'electron'
import type { Session } from 'electron'
import { z } from 'zod'
import { PROFILE_COLORS } from '@/shared/common/constants'
import { isProfileEmoji } from '@/shared/common/emoji'
import { isPrivateProfileId, migrateProfilesSlice, nextEmoji, PRIVATE_PROFILE_ID, privateProfile } from '@/shared/common/profiles'
import { newId } from '@/shared/common/ids'
import type { Profile } from '@/shared/common/types'
import type { FeatureContext } from '@/shared/main/feature'
import { mainOutPath } from '@/shared/main/app-paths'
import { buildChromeIdentity, lowEntropyClientHintHeaders, type ChromeIdentity } from './identity'
import { loadIdentityExtension } from './identity-extension'
import { getSiteProfiles, pruneSiteProfiles, registerSiteProfiles } from './site-profiles'

export { getSiteProfiles, removeSiteProfile, setSiteProfile, siteProfileFor } from './site-profiles'

const profileEmojiSchema = z.string().min(1).max(32).refine(isProfileEmoji, { message: t('Choose a single emoji.') })

const profilesSchema = z.object({
  profiles: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      emoji: profileEmojiSchema,
      color: z.string(),
      createdAt: z.number()
    })
  )
})

interface ProfilesSlice {
  profiles: Profile[]
}

let ctxRef: FeatureContext | null = null
let profilesHandle: { get(): ProfilesSlice; update(fn: (draft: ProfilesSlice) => void): void } | null = null
const sessions = new Map<string, Session>()
const identityReady = new Map<string, Promise<void>>()
const identityDone = new Set<string>()
const identityHeadersNative = new Set<string>()

export const PROFILE_IDENTITY_ARGUMENT = '--pola-profile-identity='

export function profileIdentityArguments(): string[] {
  const metadata = getChromeIdentity().metadata
  return [`${PROFILE_IDENTITY_ARGUMENT}${encodeURIComponent(JSON.stringify(metadata))}`]
}

let cachedIdentity: ChromeIdentity | null = null
let identityIpcRegistered = false

export function getProfiles(): Profile[] {
  if (!profilesHandle) {
    return []
  }
  return profilesHandle.get().profiles
}

export function getProfile(profileId: string): Profile | undefined {
  if (isPrivateProfileId(profileId)) {
    return privateProfile()
  }
  return getProfiles().find((profile) => profile.id === profileId)
}

export function getDefaultProfileId(): string {
  const profiles = getProfiles()
  if (profiles.length === 0) {
    throw new Error(t('No profiles available'))
  }
  return profiles[0].id
}

export function resolveProfileId(profileId: string | null | undefined): string {
  if (profileId) {
    const found = getProfile(profileId)
    if (found) {
      return found.id
    }
  }
  return getDefaultProfileId()
}

let privatePartition: string | null = null
let privateSessionEnd: Promise<void> | null = null

function privatePartitionFor(): string {
  if (!privatePartition) {
    privatePartition = `private:${newId('prv')}`
  }
  return privatePartition
}

export function partitionFor(profileId: string): string {
  if (isPrivateProfileId(profileId)) {
    return privatePartitionFor()
  }
  return `persist:profile-${profileId}`
}

function systemVersion(): string {
  const get = (process as unknown as { getSystemVersion?: () => string }).getSystemVersion
  if (typeof get === 'function') {
    return get.call(process)
  }
  return release()
}

export function getChromeIdentity(): ChromeIdentity {
  if (!cachedIdentity) {
    cachedIdentity = buildChromeIdentity({
      chromeVersion: process.versions.chrome,
      platform: process.platform,
      arch: process.arch,
      systemVersion: systemVersion()
    })
  }
  return cachedIdentity
}

export function cleanUserAgent(): string {
  return buildChromeIdentity({
    chromeVersion: process.versions.chrome,
    platform: process.platform,
    arch: process.arch,
    systemVersion: ''
  }).userAgent
}

function registerIdentityIpc(): void {
  if (identityIpcRegistered) {
    return
  }
  identityIpcRegistered = true
  ipcMain.on('pola:profile-identity', (event) => {
    event.returnValue = getChromeIdentity().metadata
  })
}

function alignChromeIdentity(profileSession: Session): void {
  profileSession.registerPreloadScript({
    type: 'frame',
    filePath: mainOutPath('preload', 'identity.js'),
    includeGlobs: ['http://**', 'https://**']
  })
}

const IDENTITY_SECURE_ORIGIN = /^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1|\[::1\])([:/]|$))/

function installTemporaryClientHints(profileId: string, profileSession: Session): void {
  const headers = lowEntropyClientHintHeaders(getChromeIdentity())
  profileSession.webRequest.onBeforeSendHeaders((details, callback) => {
    if (identityHeadersNative.has(profileId) || !IDENTITY_SECURE_ORIGIN.test(details.url)) {
      callback({ requestHeaders: details.requestHeaders })
      return
    }
    const next: Record<string, string> = { ...details.requestHeaders }
    for (const [name, value] of Object.entries(headers)) {
      for (const existing of Object.keys(next)) {
        if (existing.toLowerCase() === name) {
          delete next[existing]
        }
      }
      next[name] = value
    }
    callback({ requestHeaders: next })
  })
}

function clearTemporaryClientHints(profileSession: Session): void {
  try {
    profileSession.webRequest.onBeforeSendHeaders(null)
  } catch {
    // The session may be closing.
  }
}

function startIdentityExtension(profileId: string, profileSession: Session): void {
  if (identityReady.has(profileId)) {
    return
  }
  installTemporaryClientHints(profileId, profileSession)
  const ready = loadIdentityExtension(profileSession, getChromeIdentity())
    .then(({ rulesReady }) => {
      if (rulesReady) {
        identityHeadersNative.add(profileId)
        clearTemporaryClientHints(profileSession)
      }
    })
    .catch((error) => {
      console.error('[pola] identity extension not loaded', error)
    })
    .then(() => {
      identityDone.add(profileId)
    })
  identityReady.set(profileId, ready)
}

export async function ensureIdentityReady(profileId: string): Promise<void> {
  const pending = identityReady.get(profileId)
  if (pending) {
    await pending
  }
}

export function getSession(profileId: string): Session {
  const existing = sessions.get(profileId)
  if (existing) {
    return existing
  }
  registerIdentityIpc()
  const profileSession = session.fromPartition(partitionFor(profileId))
  profileSession.setUserAgent(cleanUserAgent())
  alignChromeIdentity(profileSession)
  sessions.set(profileId, profileSession)
  ctxRef?.events.emit('profile.session-created', { profileId, session: profileSession })
  startIdentityExtension(profileId, profileSession)
  return profileSession
}

export function endPrivateSession(): Promise<void> {
  const profileSession = sessions.get(PRIVATE_PROFILE_ID)
  if (!profileSession) {
    return privateSessionEnd ?? Promise.resolve()
  }
  ctxRef?.events.emit('profile.session-ended', { profileId: PRIVATE_PROFILE_ID })
  sessions.delete(PRIVATE_PROFILE_ID)
  identityReady.delete(PRIVATE_PROFILE_ID)
  identityDone.delete(PRIVATE_PROFILE_ID)
  identityHeadersNative.delete(PRIVATE_PROFILE_ID)
  privatePartition = null
  const cleanup = (async () => {
    try {
      await profileSession.closeAllConnections()
      await profileSession.clearStorageData()
      await profileSession.clearCache()
      await profileSession.clearAuthCache()
      await profileSession.clearHostResolverCache()
    } catch (error) {
      console.warn('[pola] private session cleanup failed', error)
    }
  })()
  privateSessionEnd = cleanup
  void cleanup.finally(() => {
    if (privateSessionEnd === cleanup) {
      privateSessionEnd = null
    }
  })
  return cleanup
}

function removePartitionFolder(profileId: string): void {
  const partitionsDir = path.join(app.getPath('userData'), 'Partitions')
  if (!fs.existsSync(partitionsDir)) {
    return
  }
  const marker = `profile-${profileId}`
  for (const entry of fs.readdirSync(partitionsDir)) {
    if (entry === marker || entry === `persist:${marker}` || entry.includes(marker)) {
      fs.rmSync(path.join(partitionsDir, entry), { recursive: true, force: true })
    }
  }
}

function nextColor(): string {
  const used = new Set(getProfiles().map((profile) => profile.color))
  for (const color of PROFILE_COLORS) {
    if (!used.has(color)) {
      return color
    }
  }
  return PROFILE_COLORS[getProfiles().length % PROFILE_COLORS.length]
}

function nextProfileEmoji(): string {
  return nextEmoji(getProfiles().map((profile) => profile.emoji))
}

export function createProfile(name: string, emoji?: string): Profile {
  if (!profilesHandle) {
    throw new Error(t('Profiles not ready'))
  }
  const cleaned = name.trim()
  if (!cleaned) {
    throw new Error(t('Profile name is required'))
  }
  const profile: Profile = {
    id: newId('pr'),
    name: cleaned,
    emoji: emoji ?? nextProfileEmoji(),
    color: nextColor(),
    createdAt: Date.now()
  }
  profilesHandle.update((draft) => {
    draft.profiles.push(profile)
  })
  return profile
}

export function renameProfile(profileId: string, name: string): void {
  const cleaned = name.trim()
  if (!cleaned) {
    throw new Error(t('Profile name is required'))
  }
  if (!profilesHandle) {
    return
  }
  profilesHandle.update((draft) => {
    const found = draft.profiles.find((profile) => profile.id === profileId)
    if (!found) {
      throw new Error(t('Profile not found'))
    }
    found.name = cleaned
  })
}

export function setProfileEmoji(profileId: string, emoji: string): void {
  if (!profilesHandle) {
    return
  }
  profilesHandle.update((draft) => {
    const found = draft.profiles.find((profile) => profile.id === profileId)
    if (!found) {
      throw new Error(t('Profile not found'))
    }
    found.emoji = emoji
  })
}

export function deleteProfile(profileId: string): void {
  if (!profilesHandle) {
    return
  }
  if (getProfiles().length <= 1) {
    throw new Error(t('At least one profile must remain'))
  }
  if (!getProfile(profileId)) {
    throw new Error(t('Profile not found'))
  }
  const usage: { profileId: string; uses: string[] } = { profileId, uses: [] }
  ctxRef?.events.emit('profile.usage', usage)
  if (usage.uses.length > 0) {
    throw new Error(t('Profile is in use: {uses}', { uses: usage.uses.join(', ') }))
  }
  const profileSession = sessions.get(profileId)
  if (profileSession) {
    void profileSession.clearStorageData()
    void profileSession.clearCache()
    sessions.delete(profileId)
  }
  identityReady.delete(profileId)
  identityDone.delete(profileId)
  identityHeadersNative.delete(profileId)
  profilesHandle.update((draft) => {
    draft.profiles = draft.profiles.filter((profile) => profile.id !== profileId)
  })
  removePartitionFolder(profileId)
  pruneSiteProfiles()
  ctxRef?.events.emit('profile.deleted', { profileId })
}

export function registerProfiles(ctx: FeatureContext): void {
  ctxRef = ctx
  const handle = ctx.store.register<ProfilesSlice>('profiles', {
    version: 2,
    schema: profilesSchema,
    createDefault: () => ({ profiles: [] }),
    migrate: migrateProfilesSlice
  })
  profilesHandle = handle
  registerSiteProfiles(ctx, (profileId) => getProfiles().some((profile) => profile.id === profileId))
  ctx.view.register(() => ({ profiles: getProfiles(), siteProfiles: getSiteProfiles() }))
  ctx.commands.register({
    id: 'profiles.create',
    title: 'Create profile',
    category: 'Profiles',
    scope: 'any',
    schema: z.object({ name: z.string(), emoji: profileEmojiSchema.optional() }),
    run: async (args) => {
      const profile = createProfile(args.name, args.emoji)
      getSession(profile.id)
      await ensureIdentityReady(profile.id)
      return profile
    }
  })
  ctx.commands.register({
    id: 'profiles.setEmoji',
    title: 'Change profile emoji',
    category: 'Profiles',
    scope: 'any',
    schema: z.object({ profileId: z.string(), emoji: profileEmojiSchema }),
    run: (args) => {
      setProfileEmoji(args.profileId, args.emoji)
      return true
    }
  })
  ctx.commands.register({
    id: 'profiles.showEmojiPanel',
    title: 'Show emoji panel',
    category: 'Profiles',
    scope: 'any',
    schema: z.undefined(),
    run: () => {
      if (!app.isEmojiPanelSupported()) {
        return { shown: false }
      }
      app.showEmojiPanel()
      return { shown: true }
    }
  })
  ctx.commands.register({
    id: 'profiles.rename',
    title: 'Rename profile',
    category: 'Profiles',
    scope: 'any',
    schema: z.object({ profileId: z.string(), name: z.string() }),
    run: (args) => {
      renameProfile(args.profileId, args.name)
      return true
    }
  })
  ctx.commands.register({
    id: 'profiles.delete',
    title: 'Delete profile',
    category: 'Profiles',
    scope: 'any',
    schema: z.object({ profileId: z.string() }),
    run: (args) => {
      deleteProfile(args.profileId)
      return true
    }
  })
}

export async function startProfiles(): Promise<void> {
  if (getProfiles().length === 0) {
    const profile: Profile = {
      id: newId('pr'),
      name: t('Personal'),
      emoji: nextEmoji([]),
      color: 'blue',
      createdAt: Date.now()
    }
    profilesHandle?.update((draft) => {
      draft.profiles.push(profile)
    })
  }
  pruneSiteProfiles()
  const profiles = getProfiles()
  for (const profile of profiles) {
    getSession(profile.id)
  }
  // Profile identity (client hints ruleset) loads in the background: tabs wait for it
  // right before their first navigation while the window and views start immediately.
}
