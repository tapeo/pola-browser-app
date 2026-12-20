import { platformCopy, type PolaPlatform } from '@/shared/common/platform'

export function chromeNotFoundMessage(platform: PolaPlatform = 'darwin'): string {
  return `Google Chrome bookmarks were not found on ${platformCopy(platform).deviceNoun}.`
}

export const CHROME_NOT_FOUND = chromeNotFoundMessage('darwin')

export const CHROME_UNREADABLE = 'Chrome bookmarks could not be read. Quit Chrome and check again.'

export const CHROME_PROFILE_GONE = 'That Chrome profile is no longer available. Check again and retry.'

export const CHROME_EMPTY = 'No bookmarks to import were found in this Chrome profile.'
