import type { PermissionsPlatformDriver } from './platform'

export const win32PermissionsDriver: PermissionsPlatformDriver = {
  async requestSystemMediaAccess() {
    return true
  },
  supportsDisplayAudio() {
    return true
  }
}
