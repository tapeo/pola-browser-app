import { systemPreferences } from 'electron'
import type { PermissionsPlatformDriver, SystemMediaDevice } from './platform'

export const darwinPermissionsDriver: PermissionsPlatformDriver = {
  async requestSystemMediaAccess(devices: SystemMediaDevice[]) {
    let granted = true
    for (const device of devices) {
      try {
        const allowed = await systemPreferences.askForMediaAccess(device)
        if (!allowed) {
          granted = false
        }
      } catch {
        granted = false
      }
    }
    return granted
  },
  supportsDisplayAudio() {
    return false
  }
}
