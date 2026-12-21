import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

export const ELECTRON_FUSES = {
  version: '1',
  0: false, // RunAsNode
  1: true, // EnableCookieEncryption
  2: false, // EnableNodeOptionsEnvironmentVariable
  3: false, // EnableNodeCliInspectArguments
  4: false, // EnableEmbeddedAsarIntegrityValidation
  5: true // OnlyLoadAppFromAsar
}

export async function applyElectronFuses(context) {
  // electron-builder flips fuses after afterPack, which would invalidate VMP/code signatures;
  // do it here first so both macOS and Windows sign the final Electron binary bytes.
  if (typeof context.packager?.addElectronFuses === 'function') {
    await context.packager.addElectronFuses(context, ELECTRON_FUSES)
  }
}

export function runEvsSignPkg(appOutDir, options = {}) {
  const env = options.env ?? process.env
  const hostPlatform = options.hostPlatform ?? process.platform
  const execImpl = options.execImpl ?? execFileSync
  const log = options.log ?? console.log
  const accountName = (env.EVS_ACCOUNT_NAME ?? '').trim()
  const password = (env.EVS_PASSWD ?? '').trim()
  if (!accountName || !password) {
    log('[pola] VMP signing skipped: EVS_ACCOUNT_NAME and EVS_PASSWD are not set. DRM sites will not work in this build.')
    return false
  }
  const defaultPython = hostPlatform === 'win32' ? 'python' : 'python3'
  const python = (env.EVS_PYTHON ?? defaultPython).trim() || defaultPython
  execImpl(python, ['-m', 'castlabs_evs.vmp', '-n', 'sign-pkg', appOutDir], {
    stdio: 'inherit',
    env: {
      ...env,
      EVS_NO_ASK: '1',
      EVS_ACCOUNT_NAME: accountName,
      EVS_PASSWD: password
    }
  })
  return true
}

export default async function afterPack(context, options = {}) {
  const { electronPlatformName, appOutDir, packager } = context
  if (electronPlatformName !== 'darwin' && electronPlatformName !== 'win32') {
    return
  }
  if (electronPlatformName === 'darwin') {
    const appName = `${packager.appInfo.productFilename}.app`
    // electron-builder copies node_modules/electron/dist/Electron.app; strip any dev
    // provisioning profile when this build is not configured with one (e.g. pnpm app install).
    if (!packager.platformSpecificBuildOptions?.provisioningProfile) {
      const staleProfile = path.join(appOutDir, appName, 'Contents', 'embedded.provisionprofile')
      if (fs.existsSync(staleProfile)) {
        fs.rmSync(staleProfile, { force: true })
      }
    }
  }
  await applyElectronFuses(context)
  if (electronPlatformName === 'darwin') {
    // castLabs EVS signs the ECS package layout and must run before codesign on macOS.
    // On Windows, resedit + Authenticode modify Pola.exe during signApp(), so Windows
    // runs VMP signing in scripts/vmp-sign-win.mjs (afterSign).
    runEvsSignPkg(appOutDir, options)
  }
}
