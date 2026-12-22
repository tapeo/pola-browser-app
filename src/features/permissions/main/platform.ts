import { resolvePlatform, type PolaPlatform } from '@/shared/common/platform'
import { darwinPermissionsDriver } from './platform.darwin'
import { linuxPermissionsDriver } from './platform.linux'
import { win32PermissionsDriver } from './platform.win32'

export type SystemMediaDevice = 'camera' | 'microphone'

export interface PermissionsPlatformDriver {
  requestSystemMediaAccess(devices: SystemMediaDevice[]): Promise<boolean>
  supportsDisplayAudio(): boolean
}

const DRIVERS: Record<PolaPlatform, PermissionsPlatformDriver> = {
  darwin: darwinPermissionsDriver,
  win32: win32PermissionsDriver,
  linux: linuxPermissionsDriver
}

export function permissionsDriverFor(platform: PolaPlatform): PermissionsPlatformDriver {
  return DRIVERS[platform]
}

export const permissionsDriver = permissionsDriverFor(resolvePlatform(process.platform))
