import type { PanelState, Settings } from '@/shared/common/types'

export interface SyncAccountInfo {
  name: string
  email: string
  picture: string
}

export interface SyncSettings {
  enabled: boolean
  driveFolderId: string | null
  driveFileId: string | null
  lastKnownRemoteModifiedAt: number | null
  lastKnownRemoteHash: string | null
  lastLocalHash: string | null
  deviceId: string
  deviceName: string
  pendingApply: boolean
  pendingRemoteModifiedAt: number | null
  pendingRemoteHash: string | null
  lastSyncAt: number | null
  lastSyncDeviceName: string | null
  passphrase?: string | null
}

export interface SyncAccountStored {
  tokens: string | null
  name: string
  email: string
  picture: string
}

export interface SyncSliceEntry {
  v: number
  data: unknown
}

export interface SyncFiles {
  themes: Record<string, string>
  keybindings: string | null
}

export interface SyncEnvelope {
  format: 'pola-sync'
  formatVersion: 1
  generatedAt: string
  deviceId: string
  deviceName: string
  appVersion: string
  contentHash: string
  slices: Record<string, SyncSliceEntry>
  files: SyncFiles
}

export interface ProfilesSliceData {
  profiles: Array<{ id: string; name: string; emoji: string; color: string; createdAt: number }>
}

export interface TabsSliceData {
  tabs: Record<string, import('@/shared/common/types').TabRecord>
}

export interface SpacesSliceData {
  spaces: import('@/shared/common/types').Space[]
  folders: import('@/shared/common/types').Folder[]
  placements: Record<string, import('@/shared/common/types').Placement>
  activeSpaceId: string
  activeTabIdBySpace: Record<string, string | null>
}

export interface ThemesSliceData {
  mode: 'system' | 'light' | 'dark'
  lightId: string
  darkId: string
  legacyId?: string
}

export interface RemoteSliceData {
  profiles: ProfilesSliceData
  tabs: TabsSliceData
  spaces: SpacesSliceData
  themes: ThemesSliceData
  panel: PanelState
  settings: Settings
}

export interface SyncConflictCounts {
  spaces: number
  tabs: number
  profiles: number
}
