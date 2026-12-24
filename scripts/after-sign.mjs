import { signVmp } from './vmp.mjs'

export default async function afterSign(context, options = {}) {
  if (context.electronPlatformName !== 'win32') {
    return
  }
  signVmp(context.appOutDir, options)
}
