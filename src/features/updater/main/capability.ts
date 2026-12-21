import { app } from 'electron'
import type { UpdaterCapability } from '@/shared/common/types'
import { resolveUpdaterConfig } from './config'

export function resolveUpdaterCapability(override: UpdaterCapability | null = null): UpdaterCapability {
  if (override) {
    return override
  }
  if (!app.isPackaged) {
    return 'dev_build'
  }
  const config = resolveUpdaterConfig(process.env, false)
  if (!config.feedUrl || !config.publicKey) {
    return 'self_built'
  }
  return 'ready'
}
