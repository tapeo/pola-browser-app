import { t } from '@/shared/main/i18n'
import fs from 'node:fs'
import { Menu, nativeImage, type MenuItemConstructorOptions, type Session } from 'electron'
import { z } from 'zod'
import { isPrivateProfileId } from '@/shared/common/profiles'
import type { ExtensionInfo, ExtensionProfileState } from '@/shared/common/types'
import { getProfile, getProfiles } from '@/features/profiles/main'
import { getMainWindow } from '@/features/shell/main'
import type { FeatureContext } from '@/shared/main/feature'
import {
  extensionOptionsUrl,
  extensionProfileState,
  extensionsSchema,
  findItem,
  isEnabledIn,
  readManifestIcon,
  readManifestInfo,
  readManifestOptionsPage,
  removeProfileFromItems,
  type ExtensionsSlice
} from './registry'
import {
  ensureProfileSetup,
  forgetProfile,
  getExtensionItems,
  initExtensionsRuntime,
  isLoaded,
  isProfileSetupDone,
  loadExtensionInSession,
  loadedExtensions,
  notifyExtensions,
  setExtensionHooks,
  setupProfile,
  startExtensionRuntime,
  updateExtensionItems
} from './runtime'
import type { StoreInstallResult } from '@/shared/common/types'
import { updateInstalledExtensions } from './storeUpdate'
import { installFromStore } from './storeInstall'
import {
  handleExtensionLoaded,
  handleExtensionUnexpectedUnload,
  loadUnpacked,
  removeExtension,
  requestStoreInstall,
  setEnabled
} from './sync'

const availabilityCache = new Map<string, { mtimeMs: number; available: boolean }>()

function isExtensionAvailable(dirPath: string): boolean {
  let mtimeMs = -1
  try {
    mtimeMs = fs.statSync(dirPath).mtimeMs
  } catch {
    availabilityCache.delete(dirPath)
    return false
  }
  const cached = availabilityCache.get(dirPath)
  if (cached && cached.mtimeMs === mtimeMs) {
    return cached.available
  }
  const available = fs.existsSync(dirPath)
  availabilityCache.set(dirPath, { mtimeMs, available })
  return available
}

export function buildExtensionInfos(): ExtensionInfo[] {
  const items = getExtensionItems()
  const profiles = getProfiles()
  const loaded = new Map<string, Electron.Extension[]>()
  for (const profile of profiles) {
    loaded.set(profile.id, loadedExtensions(profile.id))
  }
  const result: ExtensionInfo[] = []
  for (const item of items) {
    const manifest = readManifestInfo(item.path)
    let version = ''
    for (const list of loaded.values()) {
      const found = list.find((extension) => extension.id === item.id)
      if (found && found.version) {
        version = found.version
        break
      }
    }
    if (!version) {
      version = manifest.version
    }
    const states: Record<string, ExtensionProfileState> = {}
    for (const profile of profiles) {
      const list = loaded.get(profile.id) ?? []
      const isLoadedNow = list.some((extension) => extension.id === item.id)
      states[profile.id] = extensionProfileState(
        item.disabledIn,
        profile.id,
        isLoadedNow,
        isProfileSetupDone(profile.id)
      )
    }
    result.push({
      id: item.id,
      name: item.name,
      version,
      source: item.source,
      path: item.path,
      available: isExtensionAvailable(item.path),
      hasOptions: manifest.optionsPage !== null,
      profiles: states
    })
  }
  return result
}

export function registerExtensions(ctx: FeatureContext): void {
  const slice = ctx.store.register<ExtensionsSlice>('extensions', {
    version: 2,
    schema: extensionsSchema,
    createDefault: () => ({ items: [] })
  })
  initExtensionsRuntime(ctx, slice)
  setExtensionHooks({
    beforeInstall: requestStoreInstall,
    onLoaded: handleExtensionLoaded,
    onUnexpectedUnload: handleExtensionUnexpectedUnload
  })
  ctx.view.register(() => ({ extensions: buildExtensionInfos() }))
  ctx.events.on('profile.session-created', (payload) => {
    const data = payload as { profileId: string; session: Session }
    if (isPrivateProfileId(data.profileId)) {
      return
    }
    setupProfile(data.profileId, data.session)
  })
  ctx.events.on('profile.deleted', (payload) => {
    const data = payload as { profileId: string }
    forgetProfile(data.profileId)
    updateExtensionItems((items) => removeProfileFromItems(items, data.profileId))
    notifyExtensions()
  })
  ctx.commands.register({
    id: 'extensions.remove',
    title: 'Remove extension',
    category: 'Extensions',
    scope: 'any',
    schema: z.object({ extensionId: z.string(), confirm: z.boolean().optional() }),
    run: (args) => removeExtension(args.extensionId, args.confirm)
  })
  ctx.commands.register({
    id: 'extensions.loadUnpacked',
    title: 'Load extension from folder',
    category: 'Extensions',
    scope: 'any',
    schema: z.object({ directory: z.string().optional() }),
    run: (args) => loadUnpacked(args.directory)
  })
  ctx.commands.register({
    id: 'extensions.setEnabled',
    title: 'Turn extension on or off in a profile',
    category: 'Extensions',
    scope: 'any',
    schema: z.object({ extensionId: z.string(), profileId: z.string(), enabled: z.boolean() }),
    run: (args) => setEnabled(args.extensionId, args.profileId, args.enabled)
  })
  ctx.commands.register({
    id: 'extensions.checkForUpdates',
    title: 'Check for extension updates',
    category: 'Extensions',
    scope: 'any',
    schema: z.undefined(),
    run: () => updateInstalledExtensions()
  })
  ctx.commands.register({
    id: 'extensions.openStore',
    title: 'Open Chrome Web Store',
    category: 'Extensions',
    scope: 'any',
    schema: z.object({ profileId: z.string().optional() }).optional(),
    run: (args) => {
      const profiles = getProfiles()
      const fallback = profiles[0]?.id ?? null
      const profileId = args?.profileId ?? fallback
      return ctx.commands.execute(
        'tabs.create',
        { url: 'https://chromewebstore.google.com/', profileId, keepProfile: true },
        { source: 'ui' }
      )
    }
  })
  ctx.commands.register({
    id: 'extensions.installFromStore',
    title: 'Install extension from the Chrome Web Store',
    category: 'Extensions',
    scope: 'any',
    schema: z.object({ extensionId: z.string().regex(/^[a-p]{32}$/), profileId: z.string().optional() }),
    run: async (args) => {
      let targetProfile = args.profileId
      if (!targetProfile) {
        const profiles = getProfiles()
        targetProfile = profiles[0]?.id
      }
      if (!targetProfile) {
        const failed: StoreInstallResult = { status: 'failed', error: t('No profile') }
        return failed
      }
      return installFromStore(args.extensionId, targetProfile)
    }
  })
  ctx.commands.register({
    id: 'extensions.openOptions',
    title: 'Open extension options',
    category: 'Extensions',
    scope: 'any',
    schema: z.object({ extensionId: z.string(), profileId: z.string().optional() }),
    run: async (args) => {
      const item = findItem(getExtensionItems(), args.extensionId)
      if (!item) {
        throw new Error(t('Extension not found'))
      }
      const page = readManifestOptionsPage(item.path)
      if (!page) {
        throw new Error(t('"{name}" has no settings page', { name: item.name }))
      }
      const url = extensionOptionsUrl(item.id, page)
      if (!url) {
        throw new Error(t('"{name}" has an invalid settings page', { name: item.name }))
      }
      let profileId = args.profileId
      if (!profileId) {
        profileId = getProfiles()[0]?.id
      }
      if (!profileId || !getProfile(profileId)) {
        throw new Error(t('Profile not found'))
      }
      if (!isEnabledIn(item, profileId)) {
        throw new Error(t('Turn on "{name}" in this profile to open its settings.', { name: item.name }))
      }
      await ensureProfileSetup(profileId)
      if (!isLoaded(profileId, item.id)) {
        await loadExtensionInSession(profileId, item)
      }
      return ctx.commands.execute('tabs.create', { url, profileId, keepProfile: true }, { source: 'ui' })
    }
  })
  ctx.commands.register({
    id: 'extensions.actionMenu',
    title: 'Extension actions menu',
    category: 'Extensions',
    scope: 'any',
    schema: z.object({
      actions: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
          hasOptions: z.boolean()
        })
      )
    }),
    run: (args) => {
      return new Promise((resolve) => {
        const window = getMainWindow()
        if (!window || window.isDestroyed()) {
          resolve(null)
          return
        }
        let settled = false
        const settle = (result: unknown): void => {
          if (settled) {
            return
          }
          settled = true
          resolve(result)
        }
        const template: MenuItemConstructorOptions[] = []
        for (const action of args.actions) {
          const item = getExtensionItems().find((candidate) => candidate.id === action.id)
          let icon: Electron.NativeImage | undefined = undefined
          if (item) {
            const iconPath = readManifestIcon(item.path)
            if (iconPath) {
              const image = nativeImage.createFromPath(iconPath)
              if (!image.isEmpty()) {
                icon = image.resize({ width: 16, height: 16 })
              }
            }
          }
          template.push({
            label: action.name,
            icon,
            click: () => settle({ kind: 'action', extensionId: action.id })
          })
          if (action.hasOptions) {
            template.push({
              label: t('Settings for {name}', { name: action.name }),
              click: () => settle({ kind: 'options', extensionId: action.id })
            })
          }
        }
        if (template.length > 0) {
          template.push({ type: 'separator' })
        }
        template.push({
          label: t('Manage extensions…'),
          click: () => settle({ kind: 'settings' })
        })
        Menu.buildFromTemplate(template).popup({
          window,
          callback: () => settle(null)
        })
      })
    }
  })
  ctx.commands.register({
    id: 'extensions.refresh',
    title: 'Refresh extension list',
    category: 'Extensions',
    scope: 'any',
    schema: z.undefined(),
    run: () => {
      ctx.ui.notify()
      return buildExtensionInfos()
    }
  })
}

export function startExtensions(): void {
  startExtensionRuntime()
}
