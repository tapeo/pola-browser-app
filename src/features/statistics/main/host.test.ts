import { describe, expect, it } from 'vitest'
import { dayKey, hostKey, rangeDayKeys, shiftDayKey } from './host'

describe('hostKey', () => {
  it('strips one leading www and lowercases the host', () => {
    expect(hostKey('https://www.Example.COM/path?q=1')).toBe('example.com')
    expect(hostKey('https://WWW.example.com')).toBe('example.com')
    expect(hostKey('https://www.www.example.com')).toBe('www.example.com')
  })

  it('ignores ports and paths', () => {
    expect(hostKey('http://localhost:3000/page')).toBe('localhost')
    expect(hostKey('https://mail.google.com/mail/u/0/')).toBe('mail.google.com')
  })

  it('rejects non-web schemes and invalid urls', () => {
    expect(hostKey('about:blank')).toBe('')
    expect(hostKey('file:///tmp/page.html')).toBe('')
    expect(hostKey('data:text/html,hi')).toBe('')
    expect(hostKey('chrome-extension://abc/page.html')).toBe('')
    expect(hostKey('not a url')).toBe('')
    expect(hostKey('')).toBe('')
  })
})

describe('day keys', () => {
  it('formats local dates as YYYY-MM-DD', () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })

  it('shifts across month and year boundaries', () => {
    expect(shiftDayKey('2026-12-17', -29)).toBe('2026-11-18')
    expect(shiftDayKey('2026-01-02', -2)).toBe('2025-12-31')
  })

  it('returns range day keys oldest first', () => {
    const now = new Date(2026, 11, 17, 12, 0)
    expect(rangeDayKeys('today', now)).toEqual(['2026-12-17'])
    expect(rangeDayKeys('week', now)).toEqual([
      '2026-12-11',
      '2026-12-12',
      '2026-12-13',
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17'
    ])
    const month = rangeDayKeys('month', now)
    expect(month.length).toBe(30)
    expect(month[0]).toBe('2026-11-18')
    expect(month[29]).toBe('2026-12-17')
  })
})
