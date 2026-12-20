import { systemPreferences } from 'electron'
import type { PermissionsPlatformDriver } from './platform'

export const darwinPermissionsDriver: PermissionsPlatformDriver = {
  async requestSystemMediaAccess(permission) {
    try {
      if (permission === 'media') {
        const camera = await systemPreferences.askForMediaAccess('camera')
        const microphone = await systemPreferences.askForMediaAccess('microphone')
        return camera || microphone
      }
    } catch {
      return false
    }
    return true
  }
}
