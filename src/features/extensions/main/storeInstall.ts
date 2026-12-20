import { installExtension } from 'electron-chrome-web-store'
import type { StoreInstallResult } from '@/shared/common/types'
import { findItem } from './registry'
import { ensureProfileSetup, extensionsStoreDir, getExtensionItems, notifyExtensions } from './runtime'
import { clearInstalling, isInstalling, markInstalling } from './sync'

export async function installFromStore(extensionId: string, profileId: string): Promise<StoreInstallResult> {
  if (findItem(getExtensionItems(), extensionId)) {
    return { status: 'already-installed' }
  }
  if (isInstalling(extensionId)) {
    return { status: 'in-progress' }
  }
  markInstalling(extensionId)
  try {
    const profileSession = await ensureProfileSetup(profileId)
    await installExtension(extensionId, { session: profileSession, extensionsPath: extensionsStoreDir() })
    return { status: 'installed' }
  } catch (error) {
    clearInstalling(extensionId)
    notifyExtensions()
    console.error('[pola] extension install failed', error)
    let message = String(error)
    if (error instanceof Error) {
      message = error.message
    }
    return { status: 'failed', error: message }
  }
}
