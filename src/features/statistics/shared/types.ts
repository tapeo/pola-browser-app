export interface HostDayStats {
  ms: number
  visits: number
}

export type PendingStats = Record<string, Record<string, Record<string, HostDayStats>>>

export interface ProfileStatistics {
  days: Record<string, Record<string, HostDayStats>>
  favicons: Record<string, string>
}

export interface StatisticsSlice {
  byProfile: Record<string, ProfileStatistics>
}
