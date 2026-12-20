import type { DownloadItemView } from '@/shared/common/types'
import { Icon } from '@/shared/renderer/ui/Icon'

export function isActive(item: DownloadItemView): boolean {
  return item.state === 'progressing' || item.state === 'paused'
}

export function progressPercent(item: DownloadItemView): number {
  if (item.totalBytes <= 0) {
    return 0
  }
  return Math.max(0, Math.min(100, (item.receivedBytes / item.totalBytes) * 100))
}

export function itemIcon(item: DownloadItemView, size: number) {
  if (item.icon) {
    return <img src={item.icon} alt="" draggable={false} />
  }
  return <Icon name="file" size={size} />
}
