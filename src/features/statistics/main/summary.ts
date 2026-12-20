import type { StatsDay, StatsRange, StatsSite, StatsSummary } from '@/shared/common/types'
import { rangeDayKeys } from './host'
import type { StatisticsSlice } from '../shared/types'

const TOP_SITES = 8

export function buildSummary(
  slice: StatisticsSlice,
  range: StatsRange,
  profileId: string | undefined,
  now: Date
): StatsSummary {
  const keys = rangeDayKeys(range, now)
  const keySet = new Set(keys)
  const dayMs = new Map<string, number>()
  for (const key of keys) {
    dayMs.set(key, 0)
  }

  const sites = new Map<string, { ms: number; visits: number }>()
  const profileMsByHost = new Map<string, Map<string, number>>()

  const profileEntries: [string, StatisticsSlice['byProfile'][string]][] = []
  for (const [id, profile] of Object.entries(slice.byProfile)) {
    if (profileId && id !== profileId) {
      continue
    }
    profileEntries.push([id, profile])
  }

  for (const [id, profile] of profileEntries) {
    for (const [day, hosts] of Object.entries(profile.days)) {
      if (!keySet.has(day)) {
        continue
      }
      for (const [host, stats] of Object.entries(hosts)) {
        dayMs.set(day, (dayMs.get(day) ?? 0) + stats.ms)
        const site = sites.get(host)
        if (site) {
          site.ms += stats.ms
          site.visits += stats.visits
        } else {
          sites.set(host, { ms: stats.ms, visits: stats.visits })
        }
        let byProfile = profileMsByHost.get(host)
        if (!byProfile) {
          byProfile = new Map()
          profileMsByHost.set(host, byProfile)
        }
        byProfile.set(id, (byProfile.get(id) ?? 0) + stats.ms)
      }
    }
  }

  const faviconFor = (host: string): string => {
    const byProfile = profileMsByHost.get(host)
    if (!byProfile) {
      return ''
    }
    let bestId = ''
    let bestMs = -1
    let bestHasFavicon = false
    for (const [id, ms] of byProfile) {
      const profile = slice.byProfile[id]
      const hasFavicon = Boolean(profile?.favicons[host])
      if (ms > bestMs || (ms === bestMs && hasFavicon && !bestHasFavicon)) {
        bestId = id
        bestMs = ms
        bestHasFavicon = hasFavicon
      }
    }
    return slice.byProfile[bestId]?.favicons[host] ?? ''
  }

  const qualified: StatsSite[] = []
  for (const [host, site] of sites) {
    if (site.ms < 1000 && site.visits === 0) {
      continue
    }
    qualified.push({ host, favicon: faviconFor(host), ms: site.ms, visits: site.visits })
  }
  qualified.sort((a, b) => {
    if (b.ms !== a.ms) {
      return b.ms - a.ms
    }
    if (b.visits !== a.visits) {
      return b.visits - a.visits
    }
    return a.host.localeCompare(b.host)
  })

  const days: StatsDay[] = keys.map((date) => ({ date, ms: dayMs.get(date) ?? 0 }))
  let totalMs = 0
  for (const day of days) {
    totalMs += day.ms
  }
  let visits = 0
  for (const site of sites.values()) {
    if (site.ms >= 1000 || site.visits > 0) {
      visits += site.visits
    }
  }

  return {
    totalMs,
    sites: qualified.length,
    visits,
    days,
    top: qualified.slice(0, TOP_SITES)
  }
}
