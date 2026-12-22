import type { PermissionsPlatformDriver } from './platform'

export const linuxPermissionsDriver: PermissionsPlatformDriver = {
  async requestSystemMediaAccess() {
    return true
  },
  supportsDisplayAudio() {
    return false
  }
}
