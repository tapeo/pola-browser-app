import { describe, expect, it } from 'vitest'
import { buildSummary } from './summary'
import type { StatisticsSlice } from '../shared/types'

const NOW = new Date(2026, 11, 17, 12, 0)

function slice(): StatisticsSlice {
  return {
    byProfile: {
      p1: {
        days: {
          '2026-12-17': {
            'example.com': { ms: 3600000, visits: 3 },
            'tiny.com': { ms: 500, visits: 0 },
            'visit-only.com': { ms: 0, visits: 1 }
          },
          '2026-12-16': { 'example.com': { ms: 1800000, visits: 1 } },
          '2026-11-20': { 'old.com': { ms: 9000000, visits: 50 } }
        },
        favicons: { 'example.com': 'data:image/png;base64,P1' }
      },
      p2: {
        days: {
          '2026-12-17': {
            'example.com': { ms: 600000, visits: 1 },
            'other.com': { ms: 7200000, visits: 4 }
          }
        },
        favicons: {
          'example.com': 'data:image/png;base64,P2',
          'other.com': 'data:image/png;base64,O'
        }
      }
    }
  }
}

describe('buildSummary', () => {
  it('aggregates all profiles for the last 7 days', () => {
    const summary = buildSummary(slice(), 'week', undefined, NOW)
    expect(summary.days.length).toBe(7)
    expect(summary.days[0].date).toBe('2026-12-11')
    expect(summary.days[6].date).toBe('2026-12-17')
    expect(summary.totalMs).toBe(3600000 + 1800000 + 600000 + 7200000 + 500)
    expect(summary.sites).toBe(3)
    expect(summary.visits).toBe(3 + 1 + 1 + 1 + 4)
    expect(summary.days[6].ms).toBe(3600000 + 500 + 600000 + 7200000)
  })

  it('filters by profile and by range', () => {
    const today = buildSummary(slice(), 'today', 'p1', NOW)
    expect(today.days).toEqual([{ date: '2026-12-17', ms: 3600500 }])
    expect(today.sites).toBe(2)
    expect(today.visits).toBe(4)
    expect(today.top.map((site) => site.host)).toEqual(['example.com', 'visit-only.com'])
    const p2 = buildSummary(slice(), 'week', 'p2', NOW)
    expect(p2.top.map((site) => site.host)).toEqual(['other.com', 'example.com'])
  })

  it('uses the favicon of the profile with the most time for the host', () => {
    const summary = buildSummary(slice(), 'week', undefined, NOW)
    const example = summary.top.find((site) => site.host === 'example.com')
    expect(example?.favicon).toBe('data:image/png;base64,P1')
    const p2Only = buildSummary(slice(), 'week', 'p2', NOW)
    expect(p2Only.top.find((site) => site.host === 'example.com')?.favicon).toBe('data:image/png;base64,P2')
  })

  it('returns 30 day keys for the month range and keeps the top 8', () => {
    const days: Record<string, Record<string, { ms: number; visits: number }>> = {}
    for (let index = 0; index < 12; index += 1) {
      days['2026-12-17'] = days['2026-12-17'] ?? {}
      days['2026-12-17'][`site-${String(index).padStart(2, '0')}.com`] = { ms: (index + 1) * 1000, visits: index }
    }
    const summary = buildSummary({ byProfile: { p1: { days, favicons: {} } } }, 'month', undefined, NOW)
    expect(summary.days.length).toBe(30)
    expect(summary.top.length).toBe(8)
    expect(summary.top[0].host).toBe('site-11.com')
    expect(summary.top[7].host).toBe('site-04.com')
  })
})
