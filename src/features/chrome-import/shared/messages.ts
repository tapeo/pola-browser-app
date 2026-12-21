import { platformCopy, type PolaPlatform } from '@/shared/common/platform'
import { translate, type Locale } from '@/shared/common/i18n'

export function chromeNotFoundMessage(platform: PolaPlatform = 'darwin', locale: Locale = 'en'): string {
  return translate(locale, 'Google Chrome bookmarks were not found on {device}.', { device: platformCopy(platform, locale).deviceNoun })
}

export const CHROME_NOT_FOUND = chromeNotFoundMessage('darwin')

export const CHROME_UNREADABLE = 'Chrome bookmarks could not be read. Quit Chrome and check again.'

export const CHROME_NO_ACCESS =
  'Pola needs access to data from other apps to read Chrome bookmarks. Turn it on in System Settings › Privacy & Security › Files & Folders, then check again.'

export const CHROME_PROFILE_GONE = 'That Chrome profile is no longer available. Check again and retry.'

export const CHROME_EMPTY = 'No bookmarks to import were found in this Chrome profile.'
