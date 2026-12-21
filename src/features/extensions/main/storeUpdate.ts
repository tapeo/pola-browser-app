import { downloadExtension } from 'electron-chrome-web-store'
import type { ExtensionUpdateResult } from '@/shared/common/types'
import { getProfiles } from '@/features/profiles/main'
import { findItem } from './registry'
import { runExclusive } from './queue'
import {
  ensureProfileSetup,
  extensionsStoreDir,
  getExtensionItems,
  loadExtensionInSession,
  notifyExtensions,
  unloadExtension,
  updateExtensionItems
} from './runtime'
import { updateStoreExtensions } from './updates'

export async function updateInstalledExtensions(): Promise<ExtensionUpdateResult> {
  try {
    return await runExclusive(() => {
      return updateStoreExtensions({
        storeDir: extensionsStoreDir(),
        items: getExtensionItems(),
        profileIds: getProfiles().map((profile) => profile.id),
        fetchImpl: globalThis.fetch,
        downloadExtension: (extensionId, extensionsDir) => downloadExtension(extensionId, extensionsDir),
        ensureProfileSetup: async (profileId) => {
          await ensureProfileSetup(profileId)
        },
        unload: unloadExtension,
        load: async (profileId, target) => {
          await loadExtensionInSession(profileId, target)
        },
        updatePath: (extensionId, nextPath) => {
          updateExtensionItems((items) => {
            const item = findItem(items, extensionId)
            if (item) {
              item.path = nextPath
            }
          })
        }
      })
    })
  } finally {
    notifyExtensions()
  }
}
