import type { PolaPlatform } from '@/shared/common/platform'

export const DEFAULT_FEED_URL = 'https://polabrowser.com/updates/v1/mac-arm64/latest.json'
export const DEFAULT_WINDOWS_FEED_URL = 'https://polabrowser.com/updates/v1/win-x64/latest.json'
export const DOWNLOAD_PAGE_URL = 'https://polabrowser.com/download'
export const CHANGELOG_URL = 'https://polabrowser.com/changelog'

export function defaultFeedUrlFor(platform: PolaPlatform): string {
  if (platform === 'win32') {
    return DEFAULT_WINDOWS_FEED_URL
  }
  return DEFAULT_FEED_URL
}

export const INITIAL_CHECK_DELAY_MS = 15 * 1000
export const RECHECK_INTERVAL_MS = 6 * 60 * 60 * 1000
export const RETRY_BASE_DELAY_MS = 15 * 60 * 1000
export const RETRY_MAX_DELAY_MS = 6 * 60 * 60 * 1000

export const CHECK_TIMEOUT_MS = 30 * 1000
export const INSTALL_TIMEOUT_MS = 120 * 1000
export const REDIRECT_TIMEOUT_MS = 60 * 1000

export const MAX_REDIRECTS = 5
export const MAX_FEED_BYTES = 1024 * 1024

export const MIN_FREE_DISK_FLOOR_BYTES = 400 * 1024 * 1024
export const FREE_DISK_MULTIPLIER = 3

export const PROGRESS_NOTIFY_INTERVAL_MS = 250

export const UPDATE_TEMP_DIR = 'updates-staging'
