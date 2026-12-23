import { systemPreferences } from 'electron'
import type { PasswordsPlatformDriver } from './platform'

export const darwinPasswordsDriver: PasswordsPlatformDriver = {
  async verifyUser(reason: string) {
    try {
      if (!systemPreferences.canPromptTouchID()) {
        return true
      }
      await systemPreferences.promptTouchID(reason)
      return true
    } catch {
      return false
    }
  }
}
