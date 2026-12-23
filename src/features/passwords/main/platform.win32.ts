import type { PasswordsPlatformDriver } from './platform'

export const win32PasswordsDriver: PasswordsPlatformDriver = {
  async verifyUser() {
    return true
  }
}
