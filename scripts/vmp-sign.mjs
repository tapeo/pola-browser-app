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
  const accountName = (process.env.EVS_ACCOUNT_NAME ?? '').trim()
  const password = (process.env.EVS_PASSWD ?? '').trim()
  if (!accountName || !password) {
    console.log('[pola] VMP signing skipped: EVS_ACCOUNT_NAME and EVS_PASSWD are not set. DRM sites will not work in this build.')
    return
  }
  const python = (process.env.EVS_PYTHON ?? 'python3').trim()
  const { execFileSync } = await import('node:child_process')
  // castLabs EVS signs the ECS package layout and must run before codesign on macOS.
  execFileSync(python, ['-m', 'castlabs_evs.vmp', '-n', 'sign-pkg', appOutDir], {
    stdio: 'inherit',
    env: {
      ...process.env,
      EVS_NO_ASK: '1',
      EVS_ACCOUNT_NAME: accountName,
      EVS_PASSWD: password
    }
  })
}
