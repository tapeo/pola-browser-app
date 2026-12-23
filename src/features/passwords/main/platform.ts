import { resolvePlatform, type PolaPlatform } from '@/shared/common/platform'
import { darwinPasswordsDriver } from './platform.darwin'
import { linuxPasswordsDriver } from './platform.linux'
import { win32PasswordsDriver } from './platform.win32'

export interface PasswordsPlatformDriver {
  verifyUser(reason: string): Promise<boolean>
}

const DRIVERS: Record<PolaPlatform, PasswordsPlatformDriver> = {
  darwin: darwinPasswordsDriver,
  win32: win32PasswordsDriver,
  linux: linuxPasswordsDriver
}

export function passwordsDriverFor(platform: PolaPlatform): PasswordsPlatformDriver {
  return DRIVERS[platform]
}

export const passwordsDriver = passwordsDriverFor(resolvePlatform(process.platform))

let authOverride: boolean | null = null

export function setPasswordsAuthOverride(value: boolean | null): void {
  authOverride = value
}

export async function verifyUser(reason: string): Promise<boolean> {
  if (authOverride !== null) {
    return authOverride
  }
  return passwordsDriver.verifyUser(reason)
}
