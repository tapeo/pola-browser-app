import { translate, type Locale } from '@/shared/common/i18n'

export const SAFARI_NOT_FOUND = 'Safari bookmarks were not found on this Mac.'

export const SAFARI_NO_ACCESS =
  'Pola needs Full Disk Access to read Safari bookmarks. Turn it on in System Settings › Privacy & Security › Full Disk Access, then reopen Pola.'

export const SAFARI_UNREADABLE = 'Safari bookmarks could not be read.'

export const SAFARI_EMPTY = 'No bookmarks to import were found in Safari.'

export function safariErrorMessage(message: string, locale: Locale = 'en'): string {
  if (message === SAFARI_NOT_FOUND || message === SAFARI_NO_ACCESS || message === SAFARI_UNREADABLE || message === SAFARI_EMPTY) {
    return translate(locale, message)
  }
  return message
}
