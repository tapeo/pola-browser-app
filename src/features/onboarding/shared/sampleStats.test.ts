import { describe, expect, it } from 'vitest'
import { formatDuration, formatVisits } from '@/shared/common/format'
import {
  SAMPLE_DAY_MS,
  SAMPLE_SITE_COUNT,
  SAMPLE_TOP_SITES,
  SAMPLE_TOTAL_MS,
  SAMPLE_VISIT_COUNT,
  sampleWeek
} from './sampleStats'

describe('sampleWeek', () => {
  it('returns seven days ending today with weekday labels', () => {
    const week = sampleWeek(new Date(2026, 11, 17))
    expect(week.map((day) => day.label)).toEqual(['F', 'S', 'S', 'M', 'T', 'W', 'T'])
    expect(week.map((day) => day.ms)).toEqual([...SAMPLE_DAY_MS])
    expect(week.map((day) => day.today)).toEqual([false, false, false, false, false, false, true])
  })
})

describe('sample statistics', () => {
  it('formats totals and daily average as intended', () => {
    expect(formatDuration(SAMPLE_TOTAL_MS)).toBe('8h 35m')
    expect(formatDuration(SAMPLE_TOTAL_MS / 7)).toBe('1h 13m')
    expect(formatVisits(SAMPLE_VISIT_COUNT)).toBe('236 visits')
  })

  it('keeps top sites consistent with the totals', () => {
    expect(SAMPLE_TOP_SITES).toHaveLength(3)
    let siteMs = 0
    let siteVisits = 0
    for (const site of SAMPLE_TOP_SITES) {
      siteMs += site.ms
      siteVisits += site.visits
      expect(site.host.endsWith('.example.com')).toBe(true)
    }
    expect(siteMs).toBeLessThanOrEqual(SAMPLE_TOTAL_MS)
    expect(siteVisits).toBeLessThanOrEqual(SAMPLE_VISIT_COUNT)
    for (let index = 1; index < SAMPLE_TOP_SITES.length; index += 1) {
      expect(SAMPLE_TOP_SITES[index - 1].ms).toBeGreaterThanOrEqual(SAMPLE_TOP_SITES[index].ms)
    }
    expect(SAMPLE_SITE_COUNT).toBeGreaterThanOrEqual(SAMPLE_TOP_SITES.length)
  })
})
