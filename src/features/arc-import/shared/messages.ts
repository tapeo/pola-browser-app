import { platformCopy, type PolaPlatform } from '@/shared/common/platform'

export function arcNotFoundMessage(platform: PolaPlatform = 'darwin'): string {
  return `Arc data was not found on ${platformCopy(platform).deviceNoun}.`
}

export const ARC_NOT_FOUND = arcNotFoundMessage('darwin')

export const ARC_UNREADABLE = 'Arc data could not be read. Quit Arc and check again.'

export const ARC_PROFILE_GONE = 'That Arc profile is no longer available. Check again and retry.'

export const ARC_EMPTY = 'No pinned tabs or favorites to import were found in this Arc profile.'
