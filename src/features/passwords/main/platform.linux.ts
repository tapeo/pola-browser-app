import type { PasswordsPlatformDriver } from './platform'

export const linuxPasswordsDriver: PasswordsPlatformDriver = {
  async verifyUser() {
    return true
  }
}
