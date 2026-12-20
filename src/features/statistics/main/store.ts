import { z } from 'zod'
import { Store, type SliceHandle } from '@/shared/main/store'
import { shiftDayKey } from './host'
import type { HostDayStats, PendingStats, ProfileStatistics, StatisticsSlice } from '../shared/types'

export const RETENTION_DAYS = 30
export const MAX_HOSTS_PER_DAY = 300
export const MAX_FAVICON_LENGTH = 8192

const hostDaySchema = z.object({
  ms: z.number(),
  visits: z.number()
})

const profileSchema = z.object({
  days: z.record(z.string(), z.record(z.string(), hostDaySchema)),
  favicons: z.record(z.string(), z.string())
})

export const statisticsSchema = z.object({
  byProfile: z.record(z.string(), profileSchema)
}) as z.ZodType<StatisticsSlice>

function createEmptyProfile(): ProfileStatistics {
  return { days: {}, favicons: {} }
}

function compareHosts(a: [string, HostDayStats], b: [string, HostDayStats]): number {
  if (b[1].ms !== a[1].ms) {
    return b[1].ms - a[1].ms
  }
  if (b[1].visits !== a[1].visits) {
    return b[1].visits - a[1].visits
  }
  return a[0].localeCompare(b[0])
}

export function mergePending(slice: StatisticsSlice, pending: PendingStats): void {
  for (const [profileId, days] of Object.entries(pending)) {
    let profile = slice.byProfile[profileId]
    if (!profile) {
      profile = createEmptyProfile()
      slice.byProfile[profileId] = profile
    }
    for (const [day, hosts] of Object.entries(days)) {
      let storedDay = profile.days[day]
      if (!storedDay) {
        storedDay = {}
        profile.days[day] = storedDay
      }
      for (const [host, stats] of Object.entries(hosts)) {
        const existing = storedDay[host]
        if (existing) {
          existing.ms += stats.ms
          existing.visits += stats.visits
        } else {
          storedDay[host] = { ms: stats.ms, visits: stats.visits }
        }
      }
    }
  }
}

export function pruneProfile(profile: ProfileStatistics, todayKey: string, liveFavicons?: Record<string, string>): void {
  const cutoff = shiftDayKey(todayKey, -(RETENTION_DAYS - 1))
  for (const day of Object.keys(profile.days)) {
    if (day < cutoff) {
      delete profile.days[day]
    }
  }
  const usedHosts = new Set<string>()
  for (const [day, hosts] of Object.entries(profile.days)) {
    const entries = Object.entries(hosts)
    for (const [host] of entries) {
      usedHosts.add(host)
    }
    if (entries.length > MAX_HOSTS_PER_DAY) {
      entries.sort(compareHosts)
      const keep = new Set(entries.slice(0, MAX_HOSTS_PER_DAY).map(([host]) => host))
      for (const [host] of entries) {
        if (!keep.has(host)) {
          delete hosts[host]
        }
      }
    }
    if (Object.keys(hosts).length === 0) {
      delete profile.days[day]
    }
  }
  if (liveFavicons) {
    for (const host of usedHosts) {
      if (profile.favicons[host]) {
        continue
      }
      const favicon = liveFavicons[host]
      if (favicon && favicon.length <= MAX_FAVICON_LENGTH) {
        profile.favicons[host] = favicon
      }
    }
  }
  const retainedHosts = new Set<string>()
  for (const hosts of Object.values(profile.days)) {
    for (const host of Object.keys(hosts)) {
      retainedHosts.add(host)
    }
  }
  for (const host of Object.keys(profile.favicons)) {
    if (!retainedHosts.has(host)) {
      delete profile.favicons[host]
    }
  }
}

export class StatisticsRepo {
  private store: Store
  private handle: SliceHandle<StatisticsSlice>

  constructor(dir: string, options?: { fileName?: string; saveDelayMs?: number }) {
    this.store = new Store({
      dir,
      fileName: options?.fileName ?? 'statistics.json',
      saveDelayMs: options?.saveDelayMs ?? 2000
    })
    this.handle = this.store.register<StatisticsSlice>('statistics', {
      version: 1,
      schema: statisticsSchema,
      createDefault: () => ({ byProfile: {} })
    })
  }

  load(todayKey: string): void {
    this.store.load()
    this.pruneAll(todayKey)
  }

  flush(): void {
    this.store.flush()
  }

  get(): StatisticsSlice {
    return this.handle.get()
  }

  commit(pending: PendingStats, favicons: Record<string, Record<string, string>>, todayKey: string): boolean {
    if (Object.keys(pending).length === 0) {
      return false
    }
    this.handle.update((draft) => {
      mergePending(draft, pending)
      for (const [profileId, profile] of Object.entries(draft.byProfile)) {
        pruneProfile(profile, todayKey, favicons[profileId])
        if (Object.keys(profile.days).length === 0) {
          delete draft.byProfile[profileId]
        }
      }
    })
    return true
  }

  clear(profileId?: string): void {
    this.handle.update((draft) => {
      if (profileId) {
        delete draft.byProfile[profileId]
        return
      }
      draft.byProfile = {}
    })
  }

  deleteProfile(profileId: string): void {
    this.clear(profileId)
  }

  private pruneAll(todayKey: string): void {
    const profiles = this.handle.get().byProfile
    if (Object.keys(profiles).length === 0) {
      return
    }
    const cutoff = shiftDayKey(todayKey, -(RETENTION_DAYS - 1))
    let needs = false
    for (const profile of Object.values(profiles)) {
      if (Object.keys(profile.days).length === 0) {
        needs = true
        break
      }
      const usedHosts = new Set<string>()
      for (const day of Object.keys(profile.days)) {
        if (day < cutoff) {
          needs = true
          break
        }
        const hosts = profile.days[day]
        const hostCount = Object.keys(hosts).length
        if (hostCount === 0 || hostCount > MAX_HOSTS_PER_DAY) {
          needs = true
          break
        }
        for (const host of Object.keys(hosts)) {
          usedHosts.add(host)
        }
      }
      if (needs) {
        break
      }
      for (const host of Object.keys(profile.favicons)) {
        if (!usedHosts.has(host)) {
          needs = true
          break
        }
      }
      if (needs) {
        break
      }
    }
    if (!needs) {
      return
    }
    this.handle.update((draft) => {
      for (const [profileId, profile] of Object.entries(draft.byProfile)) {
        pruneProfile(profile, todayKey)
        if (Object.keys(profile.days).length === 0) {
          delete draft.byProfile[profileId]
        }
      }
    })
  }
}
