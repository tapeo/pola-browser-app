export default async function afterPack(context) {
  const { electronPlatformName, appOutDir, packager } = context
  if (electronPlatformName !== 'darwin') {
    return
  }
  const fs = await import('node:fs')
  const path = await import('node:path')
  const appName = `${packager.appInfo.productFilename}.app`
  // electron-builder copies node_modules/electron/dist/Electron.app; strip any dev
  // provisioning profile when this build is not configured with one (e.g. pnpm app install).
  if (!packager.platformSpecificBuildOptions?.provisioningProfile) {
    const staleProfile = path.join(appOutDir, appName, 'Contents', 'embedded.provisionprofile')
    if (fs.existsSync(staleProfile)) {
      fs.rmSync(staleProfile, { force: true })
    }
  }
  const evsPath = process.env.EVS_ACCOUNT_NAME
  const password = process.env.EVS_PASSWD
  if (!evsPath || !password) {
    console.log('[pola] VMP signing skipped: EVS_ACCOUNT_NAME and EVS_PASSWD are not set. DRM sites will not work in this build.')
    return
  }
  const tool = path.join(appOutDir, appName, 'Contents', 'MacOS', 'castlabs_evs.vmp')
  if (!process.env.EVS_LD_LIBRARY_PATH) {
    console.log('[pola] VMP signing skipped: EVS_LD_LIBRARY_PATH is not set.')
    return
  }
  const { execFileSync } = await import('node:child_process')
  execFileSync(tool, ['sign-pkg', path.join(appOutDir, appName)], {
    stdio: 'inherit',
    env: {
      ...process.env,
      LD_LIBRARY_PATH: process.env.EVS_LD_LIBRARY_PATH
    }
  })
}
