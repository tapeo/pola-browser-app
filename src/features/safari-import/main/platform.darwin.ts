import os from 'node:os'
import path from 'node:path'
import type { SafariImportDriver } from './platform'

export const darwinSafariImportDriver: SafariImportDriver = {
  isSupported() {
    return true
  },
  bookmarksPath() {
    return path.join(os.homedir(), 'Library', 'Safari', 'Bookmarks.plist')
  },
  faviconCachePath() {
    return path.join(os.homedir(), 'Library', 'Safari', 'Favicon Cache')
  },
  accessSettingsUrl() {
    return 'x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles'
  }
}
