import type { SafariImportDriver } from './platform'

export const win32SafariImportDriver: SafariImportDriver = {
  isSupported() {
    return false
  },
  bookmarksPath() {
    return ''
  },
  faviconCachePath() {
    return ''
  },
  accessSettingsUrl() {
    return ''
  }
}
