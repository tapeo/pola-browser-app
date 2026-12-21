import { platformCopy, type PolaPlatform } from '@/shared/common/platform'
import { translate, type Locale } from '@/shared/common/i18n'
import type { PanelState, Settings } from '@/shared/common/types'
import type { RemoteSliceData, SyncFiles } from './types'

export const SYNCED_SLICES = ['profiles', 'tabs', 'spaces', 'themes', 'panel', 'settings'] as const
export type SyncedSliceName = (typeof SYNCED_SLICES)[number]

export const MAX_KEYBINDINGS_BYTES = 256 * 1024
export const MAX_THEME_FILE_BYTES = 256 * 1024
export const MAX_THEME_FILES = 100

export function syncsKeybindingsFile(platform: PolaPlatform): boolean {
  return platform === 'darwin'
}

export function isSyncedSlice(name: string): name is SyncedSliceName {
  return (SYNCED_SLICES as readonly string[]).includes(name)
}

function capitalize(value: string): string {
  if (!value) {
    return value
  }
  return value[0].toUpperCase() + value.slice(1)
}

export function sanitizeDeviceName(raw: string, platform: PolaPlatform = 'darwin'): string {
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 64)
  return cleaned || capitalize(platformCopy(platform).deviceNoun)
}

export function exportSettings(settings: Settings): Settings {
  return { ...settings, downloadDir: '' }
}

export function restoreDownloadDir(settings: Settings, localDownloadDir: string): Settings {
  return { ...settings, downloadDir: localDownloadDir }
}

export function isValidThemeFile(name: string, text: string): boolean {
  if (!name.endsWith('.json')) {
    return false
  }
  if (name.startsWith('.')) {
    return false
  }
  if (name === 'theme.schema.json') {
    return false
  }
  if (text.length > MAX_THEME_FILE_BYTES) {
    return false
  }
  try {
    const parsed = JSON.parse(text)
    return Boolean(parsed) && typeof parsed === 'object' && !Array.isArray(parsed)
  } catch {
    return false
  }
}

export function sanitizeFiles(files: SyncFiles): SyncFiles {
  const themes: Record<string, string> = {}
  let count = 0
  for (const [name, text] of Object.entries(files.themes)) {
    if (count >= MAX_THEME_FILES) {
      break
    }
    if (!isValidThemeFile(name, text)) {
      continue
    }
    themes[name] = text
    count += 1
  }
  let keybindings: string | null = files.keybindings
  if (keybindings !== null) {
    if (keybindings.length > MAX_KEYBINDINGS_BYTES) {
      keybindings = null
    } else {
      try {
        JSON.parse(keybindings)
      } catch {
        keybindings = null
      }
    }
  }
  return { themes, keybindings }
}

export type RepairResult =
  | { ok: true; data: RemoteSliceData; warnings: string[] }
  | { ok: false; error: string }

export function repairReferences(input: RemoteSliceData, localDownloadDir: string, locale: Locale = 'en'): RepairResult {
  const warnings: string[] = []
  const profiles = input.profiles.profiles
  if (profiles.length === 0) {
    return { ok: false, error: translate(locale, 'The Drive copy has no profiles.') }
  }
  const profileIds = new Set(profiles.map((profile) => profile.id))
  const firstProfileId = profiles[0].id
  const remapProfile = (profileId: string): string => {
    if (profileIds.has(profileId)) {
      return profileId
    }
    warnings.push(translate(locale, 'Unknown profile {id}, using {first}', { id: profileId, first: firstProfileId }))
    return firstProfileId
  }

  const tabs = input.tabs.tabs
  const tabIds = new Set(Object.keys(tabs))
  for (const [tabId, record] of Object.entries(tabs)) {
    if (!profileIds.has(record.profileId)) {
      tabs[tabId] = { ...record, profileId: remapProfile(record.profileId) }
    }
  }

  const spaces = input.spaces
  spaces.spaces = spaces.spaces.map((space) => {
    if (profileIds.has(space.defaultProfileId)) {
      return space
    }
    return { ...space, defaultProfileId: remapProfile(space.defaultProfileId) }
  })
  const spaceIds = new Set(spaces.spaces.map((space) => space.id))
  const keptFolders = spaces.folders.filter((folder) => {
    if (spaceIds.has(folder.spaceId)) {
      return true
    }
    warnings.push(translate(locale, 'Dropped folder {id} in unknown space', { id: folder.id }))
    return false
  })
  spaces.folders = keptFolders
  const folderById = new Map(keptFolders.map((folder) => [folder.id, folder]))

  const placements: RemoteSliceData['spaces']['placements'] = {}
  for (const [tabId, placement] of Object.entries(spaces.placements)) {
    if (!tabIds.has(tabId)) {
      warnings.push(translate(locale, 'Dropped placement for unknown tab {id}', { id: tabId }))
      continue
    }
    if (placement.kind === 'essential') {
      placements[tabId] = { ...placement, spaceId: null, folderId: null }
      continue
    }
    if (!placement.spaceId || !spaceIds.has(placement.spaceId)) {
      warnings.push(translate(locale, 'Dropped placement for tab {id} in unknown space', { id: tabId }))
      continue
    }
    if (placement.folderId !== null) {
      const folder = folderById.get(placement.folderId)
      if (!folder || folder.spaceId !== placement.spaceId) {
        warnings.push(translate(locale, 'Dropped placement for tab {id} in unknown folder', { id: tabId }))
        continue
      }
    }
    placements[tabId] = placement
  }
  spaces.placements = placements

  if (!spaceIds.has(spaces.activeSpaceId)) {
    spaces.activeSpaceId = spaces.spaces.length > 0 ? spaces.spaces[0].id : ''
  }
  const activeTabs: Record<string, string | null> = {}
  for (const [spaceId, tabId] of Object.entries(spaces.activeTabIdBySpace)) {
    if (!spaceIds.has(spaceId)) {
      continue
    }
    activeTabs[spaceId] = tabId && tabIds.has(tabId) ? tabId : null
  }
  spaces.activeTabIdBySpace = activeTabs

  const panel: PanelState = {
    ...input.panel,
    profileId: input.panel.profileId === null ? null : remapProfile(input.panel.profileId)
  }

  const data: RemoteSliceData = {
    profiles: input.profiles,
    tabs: input.tabs,
    spaces,
    themes: input.themes,
    panel,
    settings: restoreDownloadDir(input.settings, localDownloadDir)
  }
  return { ok: true, data, warnings }
}
