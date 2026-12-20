import type { StatsRange } from '@/shared/common/types'

export const RANGE_DAYS: Record<StatsRange, number> = { today: 1, week: 7, month: 30 }

export function hostKey(rawUrl: string): string {
  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    return ''
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return ''
  }
  let host = parsed.hostname.toLowerCase()
  if (!host) {
    return ''
  }
  if (host.startsWith('www.')) {
    host = host.slice(4)
  }
  return host
}

export function dayKey(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function shiftDayKey(key: string, days: number): string {
  const parts = key.split('-')
  if (parts.length !== 3) {
    return key
  }
  const year = Number(parts[0])
  const month = Number(parts[1])
  const day = Number(parts[2])
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return key
  }
  return dayKey(new Date(year, month - 1, day + days))
}

export function rangeDayKeys(range: StatsRange, now: Date): string[] {
  const count = RANGE_DAYS[range]
  const keys: string[] = []
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    keys.push(dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset)))
  }
  return keys
}
