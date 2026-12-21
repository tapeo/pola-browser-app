import { isPrivateProfileId } from '@/shared/common/profiles'
import type { DownloadItemView } from '@/shared/common/types'

export function projectDownloadsForPersistence(items: DownloadItemView[]): DownloadItemView[] {
  return items.filter((item) => !isPrivateProfileId(item.profileId))
}
