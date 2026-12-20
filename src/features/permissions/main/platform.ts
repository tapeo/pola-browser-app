import { resolvePlatform, type PolaPlatform } from '@/shared/common/platform'
import { darwinPermissionsDriver } from './platform.darwin'
import { win32PermissionsDriver } from './platform.win32'

export interface PermissionsPlatformDriver {
  requestSystemMediaAccess(permission: string): Promise<boolean>
}

const DRIVERS: Record<PolaPlatform, PermissionsPlatformDriver> = {
  darwin: darwinPermissionsDriver,
  win32: win32PermissionsDriver,
  linux: win32PermissionsDriver
}

export function permissionsDriverFor(platform: PolaPlatform): PermissionsPlatformDriver {
  return DRIVERS[platform]
}

export const permissionsDriver = permissionsDriverFor(resolvePlatform(process.platform))
