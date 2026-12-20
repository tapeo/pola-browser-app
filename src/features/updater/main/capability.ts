import path from 'node:path'
import { execFile } from 'node:child_process'
import { app } from 'electron'
import type { UpdaterCapability } from '@/shared/common/types'
import { resolveUpdaterConfig } from './config'

function bundlePathForExecutable(): string {
  return path.resolve(process.execPath, '..', '..', '..')
}

function isDeveloperIdSigned(bundlePath: string): Promise<boolean> {
  return new Promise((resolve) => {
    execFile('codesign', ['-dv', '--verbose=2', bundlePath], { timeout: 5000 }, (error, stdout, stderr) => {
      if (error) {
        resolve(false)
        return
      }
      resolve(`${stdout}\n${stderr}`.includes('Developer ID Application'))
    })
  })
}

export async function resolveUpdaterCapability(
  override: UpdaterCapability | null = null
): Promise<UpdaterCapability> {
  if (override) {
    return override
  }
  if (process.platform !== 'darwin') {
    return 'unsupported'
  }
  if (!app.isPackaged) {
    return 'dev_build'
  }
  const config = resolveUpdaterConfig(process.env, false)
  if (!config.feedUrl || !config.publicKey) {
    return 'self_built'
  }
  const signed = await isDeveloperIdSigned(bundlePathForExecutable())
  if (!signed) {
    return 'self_built'
  }
  if (typeof app.isInApplicationsFolder === 'function' && !app.isInApplicationsFolder()) {
    return 'not_in_applications'
  }
  return 'ready'
}
