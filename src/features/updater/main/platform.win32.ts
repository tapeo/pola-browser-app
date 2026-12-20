import type { UpdaterPlatformDriver } from './platform'

export const win32UpdaterDriver: UpdaterPlatformDriver = {
  isSupported() {
    return false
  },
  async isSignedBuild() {
    return false
  },
  isInApplicationsFolder() {
    return false
  }
}
