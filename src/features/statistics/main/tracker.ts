import type { PendingStats } from '../shared/types'

export const MAX_SETTLE_GAP_MS = 10000

export interface TrackerSnapshot {
  counting: boolean
  profileId: string
  host: string
}

export interface TrackerEnv {
  monotonicNow(): number
  today(): string
  snapshot(): TrackerSnapshot | null
}

export class Tracker {
  private env: TrackerEnv
  private lastSnapshot: TrackerSnapshot | null = null
  private lastSettleAt: number
  private pending: PendingStats = {}

  constructor(env: TrackerEnv) {
    this.env = env
    this.lastSettleAt = env.monotonicNow()
  }

  settle(): void {
    const now = this.env.monotonicNow()
    let delta = now - this.lastSettleAt
    if (delta < 0) {
      delta = 0
    }
    if (delta > MAX_SETTLE_GAP_MS) {
      delta = MAX_SETTLE_GAP_MS
    }
    const previous = this.lastSnapshot
    if (previous && previous.counting && delta > 0 && previous.profileId && previous.host) {
      this.addMs(previous.profileId, this.env.today(), previous.host, delta)
    }
    this.lastSnapshot = this.env.snapshot()
    this.lastSettleAt = now
  }

  pause(): void {
    this.lastSnapshot = null
    this.lastSettleAt = this.env.monotonicNow()
  }

  addVisit(profileId: string, host: string): void {
    if (!profileId || !host) {
      return
    }
    this.addEntry(profileId, this.env.today(), host).visits += 1
  }

  deleteProfile(profileId: string): void {
    delete this.pending[profileId]
  }

  drain(): PendingStats {
    const drained = this.pending
    this.pending = {}
    return drained
  }

  private addMs(profileId: string, day: string, host: string, delta: number): void {
    this.addEntry(profileId, day, host).ms += delta
  }

  private addEntry(profileId: string, day: string, host: string) {
    let days = this.pending[profileId]
    if (!days) {
      days = {}
      this.pending[profileId] = days
    }
    let hosts = days[day]
    if (!hosts) {
      hosts = {}
      days[day] = hosts
    }
    let entry = hosts[host]
    if (!entry) {
      entry = { ms: 0, visits: 0 }
      hosts[host] = entry
    }
    return entry
  }
}
