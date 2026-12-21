import { t } from '@/shared/main/i18n'
import fs from 'node:fs'
import path from 'node:path'
import { profileLabel } from '@/shared/common/profiles'
import { showMessage, showOpen } from '@/shared/main/dialogs'
import { getProfile, getProfiles } from '@/features/profiles/main'
import { getMainWindow } from '@/features/shell/main'
import { findItem, isEnabledIn, type ExtensionItem } from './registry'
import {
  ensureProfileSetup,
  extensionsStoreDir,
  getExtensionItems,
  isLoaded,
  isStorePath,
  loadExtensionInSession,
  notifyExtensions,
  unloadExtension,
  updateExtensionItems,
  type StoreInstallDetails
} from './runtime'

export interface LoadUnpackedResult {
  id: string
  failed: string[]
}

let queue: Promise<unknown> = Promise.resolve()
const installing = new Set<string>()

export function isInstalling(id: string): boolean {
  return installing.has(id)
}

export function markInstalling(id: string): void {
  installing.add(id)
  setTimeout(() => {
    installing.delete(id)
  }, 60000)
}

export function clearInstalling(id: string): void {
  installing.delete(id)
}

function runExclusive<T>(task: () => Promise<T>): Promise<T> {
  const next = queue.then(task, task)
  queue = next.then(
    () => undefined,
    () => undefined
  )
  return next
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message
  }
  return String(error)
}

function profileLabels(profileIds: string[]): string {
  const labels: string[] = []
  for (const profileId of profileIds) {
    const profile = getProfile(profileId)
    if (profile) {
      labels.push(profileLabel(profile))
    }
  }
  return labels.join(', ')
}

function setProfileDisabled(extensionId: string, profileId: string, disabled: boolean): void {
  updateExtensionItems((items) => {
    const item = findItem(items, extensionId)
    if (!item) {
      return
    }
    if (disabled) {
      if (!item.disabledIn.includes(profileId)) {
        item.disabledIn.push(profileId)
      }
      return
    }
    item.disabledIn = item.disabledIn.filter((id) => id !== profileId)
  })
}

async function loadItemInProfiles(item: ExtensionItem, profileIds: string[]): Promise<string[]> {
  const failed: string[] = []
  for (const profileId of profileIds) {
    try {
      await ensureProfileSetup(profileId)
      await loadExtensionInSession(profileId, item)
    } catch {
      failed.push(profileId)
    }
  }
  return failed
}

function removeItemRecord(item: ExtensionItem): void {
  for (const profile of getProfiles()) {
    unloadExtension(profile.id, item.id)
  }
  if (item.source === 'store') {
    fs.rmSync(path.join(extensionsStoreDir(), item.id), { recursive: true, force: true })
  }
  updateExtensionItems((items) => {
    const index = items.findIndex((entry) => entry.id === item.id)
    if (index >= 0) {
      items.splice(index, 1)
    }
  })
  notifyExtensions()
}

export async function requestStoreInstall(
  details: StoreInstallDetails,
  profileId: string
): Promise<{ action: 'allow' | 'deny' }> {
  if (installing.has(details.id)) {
    return { action: 'deny' }
  }
  const item = findItem(getExtensionItems(), details.id)
  if (item) {
    if (isEnabledIn(item, profileId)) {
      return { action: 'allow' }
    }
    const profile = getProfile(profileId)
    let label = profileId
    if (profile) {
      label = profileLabel(profile)
    }
    const answer = await showMessage(getMainWindow(), {
      type: 'question',
      buttons: [t('Turn on'), t('Cancel')],
      defaultId: 0,
      cancelId: 1,
      message: t('Turn on "{name}" in this profile?', { name: item.name }),
      detail: t("It's already installed but turned off in the {profile} profile.", { profile: label }),
    })
    if (answer.response !== 0) {
      return { action: 'deny' }
    }
    setProfileDisabled(details.id, profileId, false)
    notifyExtensions()
    return { action: 'allow' }
  }
  installing.add(details.id)
  setTimeout(() => {
    installing.delete(details.id)
  }, 60000)
  const profiles = getProfiles()
  let detail = t('You can remove it later in Settings › Extensions.')
  if (profiles.length > 1) {
    detail = t('It will be turned on in all your profiles. You can turn it off for a profile in Settings › Extensions.')
  }
  const options: Electron.MessageBoxOptions = {
    type: 'question',
    buttons: [t('Add extension'), t('Cancel')],
    defaultId: 0,
    cancelId: 1,
    message: t('Add "{name}"?', { name: details.localizedName }),
    detail
  }
  if (details.icon) {
    options.icon = details.icon
  }
  const answer = await showMessage(getMainWindow(), options)
  if (answer.response !== 0) {
    installing.delete(details.id)
    return { action: 'deny' }
  }
  return { action: 'allow' }
}

export function handleExtensionLoaded(profileId: string, extension: Electron.Extension): void {
  notifyExtensions()
  if (!isStorePath(extension.path)) {
    return
  }
  installing.delete(extension.id)
  void runExclusive(async () => {
    if (findItem(getExtensionItems(), extension.id)) {
      return
    }
    const item: ExtensionItem = {
      id: extension.id,
      source: 'store',
      path: extension.path,
      name: extension.name || extension.id,
      disabledIn: []
    }
    updateExtensionItems((items) => {
      items.push(item)
    })
    notifyExtensions()
    const targets: string[] = []
    for (const profile of getProfiles()) {
      if (profile.id !== profileId) {
        targets.push(profile.id)
      }
    }
    const failed = await loadItemInProfiles(item, targets)
    notifyExtensions()
    if (failed.length > 0) {
      await showMessage(getMainWindow(), {
        type: 'warning',
        message: t('"{name}" was added, but couldn\'t be turned on in every profile', { name: item.name }),
        detail: t("It couldn't be loaded in: {profiles}. You can try again from Settings › Extensions.", { profiles: profileLabels(failed) }),
      })
    }
  })
}

export function handleExtensionUnexpectedUnload(_profileId: string, extensionId: string): void {
  notifyExtensions()
  const item = findItem(getExtensionItems(), extensionId)
  if (!item) {
    return
  }
  if (item.source !== 'store') {
    return
  }
  void runExclusive(async () => {
    const current = findItem(getExtensionItems(), extensionId)
    if (!current) {
      return
    }
    removeItemRecord(current)
  })
}

export async function loadUnpacked(directory?: string): Promise<LoadUnpackedResult | null> {
  let target = directory
  if (!target) {
    const result = await showOpen(getMainWindow(), {
      properties: ['openDirectory'],
      title: t('Choose the extension folder')
    })
    if (result.canceled || result.filePaths.length === 0) {
      return null
    }
    target = result.filePaths[0]
  }
  const resolved = path.resolve(target)
  return runExclusive(async () => {
    const existingByPath = getExtensionItems().find((item) => path.resolve(item.path) === resolved)
    if (existingByPath) {
      throw new Error(t('"{name}" is already installed.', { name: existingByPath.name }))
    }
    const targetInfo = { id: '', source: 'folder' as const, path: resolved }
    let loaded: Electron.Extension | null = null
    let firstError = ''
    const failed: string[] = []
    for (const profile of getProfiles()) {
      try {
        await ensureProfileSetup(profile.id)
        const extension = await loadExtensionInSession(profile.id, targetInfo)
        if (!loaded) {
          loaded = extension
        }
      } catch (error) {
        if (!firstError) {
          firstError = errorMessage(error)
        }
        failed.push(profile.id)
      }
    }
    if (!loaded) {
      throw new Error(t("Couldn't load the extension: {error}", { error: firstError }))
    }
    const existingById = findItem(getExtensionItems(), loaded.id)
    if (existingById) {
      for (const profile of getProfiles()) {
        unloadExtension(profile.id, loaded.id)
      }
      throw new Error(t('"{name}" is already installed.', { name: existingById.name }))
    }
    const name = loaded.name || path.basename(resolved)
    const item: ExtensionItem = {
      id: loaded.id,
      source: 'folder',
      path: resolved,
      name,
      disabledIn: []
    }
    updateExtensionItems((items) => {
      items.push(item)
    })
    notifyExtensions()
    return { id: loaded.id, failed }
  })
}

export async function setEnabled(extensionId: string, profileId: string, enabled: boolean): Promise<boolean> {
  return runExclusive(async () => {
    const item = findItem(getExtensionItems(), extensionId)
    if (!item) {
      throw new Error(t('Extension not found'))
    }
    const profile = getProfile(profileId)
    if (!profile) {
      throw new Error(t('Profile not found'))
    }
    const currentlyEnabled = isEnabledIn(item, profileId)
    if (enabled) {
      if (!currentlyEnabled) {
        setProfileDisabled(extensionId, profileId, false)
      }
      await ensureProfileSetup(profileId)
      if (!isLoaded(profileId, extensionId)) {
        try {
          await loadExtensionInSession(profileId, item)
        } catch (error) {
          setProfileDisabled(extensionId, profileId, true)
          notifyExtensions()
          throw new Error(
            t("Couldn't turn on \"{name}\" in {profile}: {error}", { name: item.name, profile: profileLabel(profile), error: errorMessage(error) })
          )
        }
      }
      notifyExtensions()
      return true
    }
    if (currentlyEnabled) {
      setProfileDisabled(extensionId, profileId, true)
    }
    unloadExtension(profileId, extensionId)
    notifyExtensions()
    return true
  })
}

export async function removeExtension(extensionId: string, confirm?: boolean): Promise<boolean> {
  const current = findItem(getExtensionItems(), extensionId)
  if (!current) {
    throw new Error(t('Extension not found'))
  }
  if (confirm) {
    const multiple = getProfiles().length > 1
    let detail = t("The folder on your disk won't be deleted.")
    if (current.source === 'store') {
      detail = t('You can add it again from the Chrome Web Store.')
      if (multiple) {
        detail = t('It will be removed from all profiles. To keep it but stop using it in a profile, turn it off there instead.')
      }
    } else if (multiple) {
      detail = t("It will be removed from all profiles. The folder on your disk won't be deleted.")
    }
    const answer = await showMessage(getMainWindow(), {
      type: 'question',
      buttons: [t('Remove'), t('Cancel')],
      defaultId: 1,
      cancelId: 1,
      message: t('Remove "{name}"?', { name: current.name }),
      detail
    })
    if (answer.response !== 0) {
      return false
    }
  }
  return runExclusive(async () => {
    const item = findItem(getExtensionItems(), extensionId)
    if (!item) {
      throw new Error(t('Extension not found'))
    }
    removeItemRecord(item)
    return true
  })
}
