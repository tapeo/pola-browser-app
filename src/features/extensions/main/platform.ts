import { resolvePlatform, type PolaPlatform } from '@/shared/common/platform'

export const extensionsPlatform: PolaPlatform = resolvePlatform(process.platform)

export function extensionUpdateServicePlatform(platform: PolaPlatform): { os: string; arch: string } {
  let os: string = platform
  if (platform === 'darwin') {
    os = 'mac'
  } else if (platform === 'win32') {
    os = 'win'
  }
  let arch: string = process.arch
  if (arch === 'ia32') {
    arch = 'x86'
  }
  return { os, arch }
}
