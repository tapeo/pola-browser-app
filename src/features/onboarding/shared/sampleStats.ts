export interface SampleSite {
  host: string
  ms: number
  visits: number
}

export interface SampleDay {
  key: string
  label: string
  ms: number
  today: boolean
}

const MINUTE_MS = 60000
const DAY_MINUTES = [62, 95, 48, 120, 84, 35, 71]

export const SAMPLE_DAY_MS: readonly number[] = DAY_MINUTES.map((minutes) => minutes * MINUTE_MS)

export const SAMPLE_TOTAL_MS = SAMPLE_DAY_MS.reduce((sum, ms) => sum + ms, 0)

export const SAMPLE_SITE_COUNT = 14

export const SAMPLE_VISIT_COUNT = 236

export const SAMPLE_TOP_SITES: readonly SampleSite[] = [
  { host: 'mail.example.com', ms: 130 * MINUTE_MS, visits: 64 },
  { host: 'docs.example.com', ms: 105 * MINUTE_MS, visits: 31 },
  { host: 'news.example.com', ms: 55 * MINUTE_MS, visits: 18 }
]

const WEEKDAY_NARROW = new Intl.DateTimeFormat('en', { weekday: 'narrow' })

export function sampleWeek(today: Date): SampleDay[] {
  const days: SampleDay[] = []
  for (let index = 0; index < SAMPLE_DAY_MS.length; index += 1) {
    const offset = SAMPLE_DAY_MS.length - 1 - index
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset)
    const key = String(index)
    days.push({
      key,
      label: WEEKDAY_NARROW.format(date),
      ms: SAMPLE_DAY_MS[index],
      today: index === SAMPLE_DAY_MS.length - 1
    })
  }
  return days
}
