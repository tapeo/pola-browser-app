import { platformCopy, type PolaPlatform } from '@/shared/common/platform'
import { translate, type Locale } from '@/shared/common/i18n'

export function arcNotFoundMessage(platform: PolaPlatform = 'darwin', locale: Locale = 'en'): string {
  return translate(locale, 'Arc data was not found on {device}.', { device: platformCopy(platform, locale).deviceNoun })
}

export function arcUnreadableMessage(locale: Locale = 'en'): string {
  return translate(locale, 'Arc data could not be read. Quit Arc and check again.')
}

export const ARC_NOT_FOUND = arcNotFoundMessage('darwin')

export const ARC_UNREADABLE = 'Arc data could not be read. Quit Arc and check again.'

export const ARC_NO_ACCESS =
  'Pola needs access to data from other apps to read Arc data. Turn it on in System Settings › Privacy & Security › Files & Folders, then check again.'

export const ARC_PROFILE_GONE = 'That Arc profile is no longer available. Check again and retry.'

export const ARC_EMPTY = 'No pinned tabs or favorites to import were found in this Arc profile.'
