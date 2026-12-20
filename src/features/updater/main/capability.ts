import { app } from 'electron'
import type { UpdaterCapability } from '@/shared/common/types'
import { resolveUpdaterConfig } from './config'
import { updaterDriver } from './platform'

export async function resolveUpdaterCapability(
  override: UpdaterCapability | null = null
): Promise<UpdaterCapability> {
  if (override) {
    return override
  }
  if (!updaterDriver.isSupported()) {
    return 'unsupported'
  }
  if (!app.isPackaged) {
    return 'dev_build'
  }
  const config = resolveUpdaterConfig(process.env, false)
  if (!config.feedUrl || !config.publicKey) {
    return 'self_built'
  }
  const signed = await updaterDriver.isSignedBuild()
  if (!signed) {
    return 'self_built'
  }
  if (!updaterDriver.isInApplicationsFolder()) {
    return 'not_in_applications'
  }
  return 'ready'
}
