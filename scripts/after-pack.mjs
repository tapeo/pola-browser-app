import fs from 'node:fs'
import path from 'node:path'

import { signVmp } from './vmp.mjs'

export const ELECTRON_FUSES = {
  version: '1',
  0: false,
  1: true,
  2: false,
  3: false,
  4: true,
  5: true
}

export async function applyElectronFuses(context) {
  if (typeof context.packager?.addElectronFuses === 'function') {
    await context.packager.addElectronFuses(context, ELECTRON_FUSES)
  }
}

export default async function afterPack(context, options = {}) {
  const { electronPlatformName, appOutDir, packager } = context
  if (electronPlatformName === 'darwin') {
    const appName = `${packager.appInfo.productFilename}.app`
    if (!packager.platformSpecificBuildOptions?.provisioningProfile) {
      const staleProfile = path.join(appOutDir, appName, 'Contents', 'embedded.provisionprofile')
      if (fs.existsSync(staleProfile)) {
        fs.rmSync(staleProfile, { force: true })
      }
    }
  }
  await applyElectronFuses(context)
  if (electronPlatformName === 'darwin') {
    signVmp(appOutDir, options)
  }
}
