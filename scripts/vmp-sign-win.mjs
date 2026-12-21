import { runEvsSignPkg } from './vmp-sign.mjs'

export default async function afterSign(context, options = {}) {
  const { electronPlatformName, appOutDir } = context
  if (electronPlatformName !== 'win32') {
    return
  }
  runEvsSignPkg(appOutDir, options)
}
