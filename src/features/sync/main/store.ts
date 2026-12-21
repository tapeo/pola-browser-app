import { randomUUID } from 'node:crypto'
import { hostname } from 'node:os'
import { Store, type SliceHandle } from '@/shared/main/store'
import { syncAccountSchema, syncSettingsSchema } from '../shared/schema'
import { sanitizeDeviceName } from '../shared/scope'
import type { SyncAccountStored, SyncSettings } from '../shared/types'
import { syncPlatform } from './platform'

function defaultSettings(): SyncSettings {
  return {
    enabled: false,
    driveFolderId: null,
    driveFileId: null,
    lastKnownRemoteModifiedAt: null,
    lastKnownRemoteHash: null,
    lastLocalHash: null,
    deviceId: randomUUID(),
    deviceName: sanitizeDeviceName(hostname(), syncPlatform),
    pendingApply: false,
    pendingRemoteModifiedAt: null,
    pendingRemoteHash: null,
    lastSyncAt: null,
    lastSyncDeviceName: null,
    passphrase: null
  }
}

function defaultAccount(): SyncAccountStored {
  return { tokens: null, name: '', email: '', picture: '' }
}

export class SyncRepo {
  private store: Store
  private settingsHandle: SliceHandle<SyncSettings>
  private accountHandle: SliceHandle<SyncAccountStored>

  constructor(dir: string, options?: { saveDelayMs?: number }) {
    this.store = new Store({ dir, fileName: 'sync.json', saveDelayMs: options?.saveDelayMs ?? 500 })
    this.settingsHandle = this.store.register<SyncSettings>('settings', {
      version: 1,
      schema: syncSettingsSchema,
      createDefault: defaultSettings
    })
    this.accountHandle = this.store.register<SyncAccountStored>('account', {
      version: 1,
      schema: syncAccountSchema,
      createDefault: defaultAccount
    })
  }

  load(): void {
    this.store.load()
    const settings = this.settingsHandle.get()
    if (!settings.deviceId) {
      this.settingsHandle.update((draft) => {
        draft.deviceId = randomUUID()
        if (!draft.deviceName) {
          draft.deviceName = sanitizeDeviceName(hostname(), syncPlatform)
        }
      })
    }
  }

  flush(): void {
    this.store.flush()
  }

  settings(): SyncSettings {
    return this.settingsHandle.get()
  }

  updateSettings(mutate: (draft: SyncSettings) => void): void {
    this.settingsHandle.update(mutate)
  }

  account(): SyncAccountStored {
    return this.accountHandle.get()
  }

  updateAccount(mutate: (draft: SyncAccountStored) => void): void {
    this.accountHandle.update(mutate)
  }

  clearAccount(): void {
    this.accountHandle.set(defaultAccount())
  }
}
