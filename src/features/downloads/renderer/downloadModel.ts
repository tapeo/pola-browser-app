import { dirPathFromFilePath, folderNameFromPath, formatBytes } from '@/shared/common/format'
import { translate, type Locale } from '@/shared/common/i18n'
import type { DownloadItemView } from '@/shared/common/types'

export type DownloadBucket = 'inProgress' | 'today' | 'yesterday' | 'earlier'

export interface DownloadSection {
  bucket: DownloadBucket
  title: string
  items: DownloadItemView[]
}

export interface DownloadMetaPart {
  text: string
  tone?: 'error'
  icon?: 'warning'
}

const BUCKET_ORDER: DownloadBucket[] = ['inProgress', 'today', 'yesterday', 'earlier']

const SECTION_TITLES: Record<DownloadBucket, string> = {
  inProgress: 'In progress',
  today: 'Today',
  yesterday: 'Yesterday',
  earlier: 'Earlier'
}

function isActiveItem(item: DownloadItemView): boolean {
  return item.state === 'progressing' || item.state === 'paused'
}

function isPausedItem(item: DownloadItemView): boolean {
  return item.state === 'paused'
}

function startOfDay(timestamp: number): number {
  const date = new Date(timestamp)
  date.setHours(0, 0, 0, 0)
  return date.getTime()
}

function dayDiff(timestamp: number, now: number): number {
  return Math.round((startOfDay(now) - startOfDay(timestamp)) / 86400000)
}

function percentOf(item: DownloadItemView): number {
  if (item.totalBytes <= 0) {
    return 0
  }
  return Math.max(0, Math.min(100, Math.round((item.receivedBytes / item.totalBytes) * 100)))
}

function normalizeDir(path: string): string {
  if (!path) {
    return ''
  }
  const trimmed = path.replace(/\/+$/, '')
  return trimmed || '/'
}

export function completedIds(items: DownloadItemView[]): Set<string> {
  return new Set(items.filter((item) => item.state === 'completed').map((item) => item.id))
}

export function newlyCompleted(seen: ReadonlySet<string>, items: DownloadItemView[], since: number): DownloadItemView[] {
  return items.filter(
    (item) => item.state === 'completed' && item.endedAt !== null && item.endedAt >= since && !seen.has(item.id)
  )
}

export function groupDownloads(items: DownloadItemView[], now: number = Date.now(), locale: Locale = 'en'): DownloadSection[] {
  const buckets: Record<DownloadBucket, DownloadItemView[]> = {
    inProgress: [],
    today: [],
    yesterday: [],
    earlier: []
  }
  for (const item of items) {
    if (isActiveItem(item)) {
      buckets.inProgress.push(item)
      continue
    }
    const timestamp = item.endedAt ?? item.startedAt
    const diff = dayDiff(timestamp, now)
    if (diff <= 0) {
      buckets.today.push(item)
    } else if (diff === 1) {
      buckets.yesterday.push(item)
    } else {
      buckets.earlier.push(item)
    }
  }
  const sections: DownloadSection[] = []
  for (const bucket of BUCKET_ORDER) {
    const bucketItems = buckets[bucket]
    if (bucketItems.length > 0) {
      sections.push({ bucket, title: translate(locale, SECTION_TITLES[bucket]), items: bucketItems })
    }
  }
  return sections
}

export function summaryText(items: DownloadItemView[], locale: Locale = 'en'): string {
  if (items.length === 0) {
    return ''
  }
  const active = items.filter(isActiveItem)
  if (active.length > 0) {
    if (active.every(isPausedItem)) {
      return translate(locale, '{count} paused', { count: active.length })
    }
    const countText = translate(locale, '{count} active', { count: active.length })
    let allKnown = true
    let received = 0
    let total = 0
    for (const item of active) {
      if (item.totalBytes <= 0) {
        allKnown = false
      }
      received += item.receivedBytes
      total += item.totalBytes
    }
    if (allKnown && total > 0) {
      return `${countText} · ${translate(locale, '{received} of {total}', { received: formatBytes(received, locale), total: formatBytes(total, locale) })}`
    }
    if (received > 0) {
      return `${countText} · ${formatBytes(received, locale)}`
    }
    return countText
  }
  if (items.length === 1) {
    return translate(locale, '{count} download', { count: items.length })
  }
  return translate(locale, '{count} downloads', { count: items.length })
}

export function sourceHost(url: string): string {
  if (!url) {
    return ''
  }
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return ''
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return ''
  }
  const hostname = parsed.hostname
  if (!hostname) {
    return ''
  }
  if (hostname.startsWith('www.')) {
    return hostname.slice(4)
  }
  return hostname
}

export function customFolderLabel(itemPath: string, defaultDownloadDir: string): string {
  const dir = dirPathFromFilePath(itemPath)
  if (!dir) {
    return ''
  }
  const defaultDir = normalizeDir(defaultDownloadDir)
  if (defaultDir && dir.toLowerCase() === defaultDir.toLowerCase()) {
    return ''
  }
  return folderNameFromPath(itemPath)
}

export function formatDownloadTime(
  timestamp: number,
  bucket: DownloadBucket,
  now: number,
  locale: string = 'en-US'
): string {
  if (bucket === 'inProgress') {
    return ''
  }
  if (bucket === 'today' || bucket === 'yesterday') {
    return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(timestamp)
  }
  const sameYear = new Date(timestamp).getFullYear() === new Date(now).getFullYear()
  const options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }
  if (!sameYear) {
    options.year = 'numeric'
  }
  return new Intl.DateTimeFormat(locale, options).format(timestamp)
}

export function downloadMetaParts(
  item: DownloadItemView,
  defaultDownloadDir: string,
  bucket: DownloadBucket,
  now: number = Date.now(),
  locale: string = 'en-US'
): DownloadMetaPart[] {
  const tr = (key: string, params?: Record<string, string | number>): string => translate(locale as Locale, key, params)
  const parts: DownloadMetaPart[] = []
  const add = (text: string) => {
    if (text) {
      parts.push({ text })
    }
  }
  const host = sourceHost(item.url)
  const itemPercent = percentOf(item)

  if (item.state === 'progressing') {
    if (item.totalBytes > 0) {
      add(tr('{received} of {total}', { received: formatBytes(item.receivedBytes, locale as Locale), total: formatBytes(item.totalBytes, locale as Locale) }))
      add(`${itemPercent}%`)
    } else {
      add(formatBytes(item.receivedBytes, locale as Locale))
    }
    add(host)
    return parts
  }

  if (item.state === 'paused') {
    add(tr('Paused'))
    if (item.totalBytes > 0) {
      add(tr('{received} of {total}', { received: formatBytes(item.receivedBytes, locale as Locale), total: formatBytes(item.totalBytes, locale as Locale) }))
      add(`${itemPercent}%`)
    } else if (item.receivedBytes > 0) {
      add(formatBytes(item.receivedBytes, locale as Locale))
    }
    add(host)
    return parts
  }

  const time = formatDownloadTime(item.endedAt ?? item.startedAt, bucket, now, locale)

  if (item.state === 'completed') {
    add(formatBytes(item.totalBytes || item.receivedBytes, locale as Locale))
    add(customFolderLabel(item.path, defaultDownloadDir))
    add(host)
    add(time)
    return parts
  }

  if (item.state === 'cancelled') {
    add(tr('Canceled'))
    add(host)
    add(time)
    return parts
  }

  parts.push({ text: tr('Interrupted'), tone: 'error', icon: 'warning' })
  add(host)
  add(time)
  return parts
}
