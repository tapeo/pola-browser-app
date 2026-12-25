import { describe, expect, it } from 'vitest'
import type { DownloadItemView } from '@/shared/common/types'
import {
  completedIds,
  customFolderLabel,
  downloadMetaParts,
  formatDownloadTime,
  groupDownloads,
  newlyCompleted,
  sourceHost,
  summaryText
} from './downloadModel'

const NOW = new Date(2026, 11, 17, 15, 0, 0).getTime()
const DEFAULT_DIR = '/Users/me/Downloads'

function item(overrides: Partial<DownloadItemView> = {}): DownloadItemView {
  return {
    id: 'dl-1',
    profileId: 'default',
    url: 'https://www.github.com/pola/releases',
    filename: 'notes.txt',
    path: `${DEFAULT_DIR}/notes.txt`,
    state: 'completed',
    receivedBytes: 131072,
    totalBytes: 131072,
    startedAt: new Date(2026, 11, 17, 14, 55, 0).getTime(),
    endedAt: new Date(2026, 11, 17, 14, 56, 0).getTime(),
    ...overrides
  }
}

describe('groupDownloads', () => {
  it('puts active downloads first and finished ones in day buckets', () => {
    const progressing = item({ id: 'progressing', state: 'progressing', endedAt: null, totalBytes: 0 })
    const paused = item({ id: 'paused', state: 'paused', endedAt: null })
    const today = item({ id: 'today', endedAt: new Date(2026, 11, 17, 9, 0, 0).getTime() })
    const yesterday = item({
      id: 'yesterday',
      state: 'cancelled',
      endedAt: new Date(2026, 11, 16, 23, 55, 0).getTime()
    })
    const earlier = item({
      id: 'earlier',
      state: 'interrupted',
      endedAt: new Date(2026, 11, 10, 8, 0, 0).getTime()
    })
    const sections = groupDownloads([progressing, today, paused, yesterday, earlier], NOW)
    expect(sections.map((section) => section.title)).toEqual(['In progress', 'Today', 'Yesterday', 'Earlier'])
    expect(sections[0].items.map((entry) => entry.id)).toEqual(['progressing', 'paused'])
    expect(sections[1].items.map((entry) => entry.id)).toEqual(['today'])
    expect(sections[2].items.map((entry) => entry.id)).toEqual(['yesterday'])
    expect(sections[3].items.map((entry) => entry.id)).toEqual(['earlier'])
  })

  it('omits empty sections and falls back to startedAt when endedAt is null', () => {
    const finished = item({ id: 'finished', endedAt: null, startedAt: new Date(2026, 11, 17, 8, 0, 0).getTime() })
    const sections = groupDownloads([finished], NOW)
    expect(sections).toHaveLength(1)
    expect(sections[0].title).toBe('Today')
    expect(groupDownloads([], NOW)).toEqual([])
  })

  it('treats timestamps in the future as today', () => {
    const future = item({ endedAt: NOW + 3600000 })
    expect(groupDownloads([future], NOW)[0].title).toBe('Today')
  })
})

describe('summaryText', () => {
  it('returns an empty string with no downloads', () => {
    expect(summaryText([])).toBe('')
  })

  it('counts finished downloads when nothing is active', () => {
    expect(summaryText([item({ id: 'a' })])).toBe('1 download')
    expect(summaryText([item({ id: 'a' }), item({ id: 'b' })])).toBe('2 downloads')
  })

  it('summarises active downloads with known total', () => {
    const one = item({
      id: 'a',
      state: 'progressing',
      endedAt: null,
      receivedBytes: 1024 * 1024,
      totalBytes: 4 * 1024 * 1024
    })
    expect(summaryText([one])).toBe('1 active · 1.0 MB of 4.0 MB')
    const second = item({
      id: 'b',
      state: 'paused',
      endedAt: null,
      receivedBytes: 1024 * 1024,
      totalBytes: 1024 * 1024
    })
    expect(summaryText([one, second])).toBe('2 active · 2.0 MB of 5.0 MB')
  })

  it('handles unknown totals and zero bytes', () => {
    const partial = item({ state: 'progressing', endedAt: null, receivedBytes: 1024 * 1024, totalBytes: 0 })
    expect(summaryText([partial])).toBe('1 active · 1.0 MB')
    const fresh = item({ state: 'progressing', endedAt: null, receivedBytes: 0, totalBytes: 0 })
    expect(summaryText([fresh])).toBe('1 active')
    expect(summaryText([fresh, item({ id: 'b', state: 'progressing', endedAt: null, receivedBytes: 0, totalBytes: 0 })])).toBe(
      '2 active'
    )
  })

  it('reports only paused when every active download is paused', () => {
    const paused = item({ state: 'paused', endedAt: null })
    expect(summaryText([paused])).toBe('1 paused')
    expect(summaryText([paused, item({ id: 'b', state: 'paused', endedAt: null })])).toBe('2 paused')
  })
})

describe('sourceHost', () => {
  it('extracts the hostname from http and https urls', () => {
    expect(sourceHost('https://www.github.com/pola/releases')).toBe('github.com')
    expect(sourceHost('http://example.com:8080/file.zip')).toBe('example.com')
    expect(sourceHost('https://sub.example.org')).toBe('sub.example.org')
  })

  it('ignores non-http urls and invalid values', () => {
    expect(sourceHost('')).toBe('')
    expect(sourceHost('not a url')).toBe('')
    expect(sourceHost('data:text/plain,hello')).toBe('')
    expect(sourceHost('blob:https://example.com/123')).toBe('')
    expect(sourceHost('file:///tmp/notes.txt')).toBe('')
  })
})

describe('customFolderLabel', () => {
  it('returns an empty string for the default download folder', () => {
    expect(customFolderLabel(`${DEFAULT_DIR}/notes.txt`, DEFAULT_DIR)).toBe('')
    expect(customFolderLabel(`${DEFAULT_DIR}/notes.txt`, `${DEFAULT_DIR}/`)).toBe('')
    expect(customFolderLabel(`${DEFAULT_DIR}/notes.txt`, '/users/me/downloads')).toBe('')
  })

  it('returns the parent folder name for other folders', () => {
    expect(customFolderLabel('/Users/me/Desktop/notes.txt', DEFAULT_DIR)).toBe('Desktop')
    expect(customFolderLabel('notes.txt', DEFAULT_DIR)).toBe('')
  })
})

describe('formatDownloadTime', () => {
  it('shows the time for today and yesterday', () => {
    const timestamp = new Date(2026, 11, 17, 10, 5, 0).getTime()
    expect(formatDownloadTime(timestamp, 'today', NOW, 'en-US')).toBe('10:05')
    expect(formatDownloadTime(timestamp, 'yesterday', NOW, 'en-US')).toBe('10:05')
  })

  it('shows the date for earlier downloads, with the year only when different', () => {
    const sameYear = new Date(2026, 11, 12, 10, 5, 0).getTime()
    const otherYear = new Date(2025, 11, 12, 10, 5, 0).getTime()
    expect(formatDownloadTime(sameYear, 'earlier', NOW, 'en-US')).toBe('Dec 12')
    expect(formatDownloadTime(otherYear, 'earlier', NOW, 'en-US')).toBe('Dec 12, 2025')
  })

  it('returns an empty string for the in-progress bucket', () => {
    expect(formatDownloadTime(NOW, 'inProgress', NOW, 'en-US')).toBe('')
  })
})

describe('downloadMetaParts', () => {
  it('describes progressing downloads with and without a known total', () => {
    const known = item({ state: 'progressing', endedAt: null, receivedBytes: 1024 * 1024, totalBytes: 4 * 1024 * 1024 })
    expect(downloadMetaParts(known, DEFAULT_DIR, 'inProgress', NOW).map((part) => part.text)).toEqual([
      '1.0 MB of 4.0 MB',
      '25%',
      'github.com'
    ])
    const unknown = item({ state: 'progressing', endedAt: null, receivedBytes: 1024 * 1024, totalBytes: 0 })
    expect(downloadMetaParts(unknown, DEFAULT_DIR, 'inProgress', NOW).map((part) => part.text)).toEqual([
      '1.0 MB',
      'github.com'
    ])
    const bare = item({ state: 'progressing', endedAt: null, url: '', receivedBytes: 0, totalBytes: 0 })
    expect(downloadMetaParts(bare, DEFAULT_DIR, 'inProgress', NOW).map((part) => part.text)).toEqual(['0 B'])
  })

  it('describes paused downloads', () => {
    const paused = item({ state: 'paused', endedAt: null, receivedBytes: 1024 * 1024, totalBytes: 4 * 1024 * 1024 })
    expect(downloadMetaParts(paused, DEFAULT_DIR, 'inProgress', NOW).map((part) => part.text)).toEqual([
      'Paused',
      '1.0 MB of 4.0 MB',
      '25%',
      'github.com'
    ])
    const unknown = item({ state: 'paused', endedAt: null, receivedBytes: 1024 * 1024, totalBytes: 0 })
    expect(downloadMetaParts(unknown, DEFAULT_DIR, 'inProgress', NOW).map((part) => part.text)).toEqual([
      'Paused',
      '1.0 MB',
      'github.com'
    ])
    const zero = item({ state: 'paused', endedAt: null, receivedBytes: 0, totalBytes: 0 })
    expect(downloadMetaParts(zero, DEFAULT_DIR, 'inProgress', NOW).map((part) => part.text)).toEqual([
      'Paused',
      'github.com'
    ])
  })

  it('describes completed downloads with size, host and time', () => {
    const completed = item({ path: '/Users/me/Desktop/notes.txt' })
    expect(downloadMetaParts(completed, DEFAULT_DIR, 'today', NOW).map((part) => part.text)).toEqual([
      '128.0 KB',
      'Desktop',
      'github.com',
      '14:56'
    ])
    const defaultFolder = item({ endedAt: new Date(2026, 11, 12, 9, 30, 0).getTime() })
    expect(downloadMetaParts(defaultFolder, DEFAULT_DIR, 'earlier', NOW).map((part) => part.text)).toEqual([
      '128.0 KB',
      'github.com',
      'Dec 12'
    ])
  })

  it('describes cancelled downloads', () => {
    const cancelled = item({
      state: 'cancelled',
      endedAt: new Date(2026, 11, 16, 18, 5, 0).getTime()
    })
    expect(downloadMetaParts(cancelled, DEFAULT_DIR, 'yesterday', NOW).map((part) => part.text)).toEqual([
      'Canceled',
      'github.com',
      '18:05'
    ])
  })

  it('marks interrupted downloads with an error part and a warning icon', () => {
    const interrupted = item({
      state: 'interrupted',
      endedAt: new Date(2026, 11, 10, 8, 0, 0).getTime()
    })
    const parts = downloadMetaParts(interrupted, DEFAULT_DIR, 'earlier', NOW)
    expect(parts[0]).toEqual({ text: 'Interrupted', tone: 'error', icon: 'warning' })
    expect(parts.slice(1).map((part) => part.text)).toEqual(['github.com', 'Dec 10'])
  })
})

describe('newlyCompleted', () => {
  const since = new Date(2026, 11, 17, 14, 0, 0).getTime()

  it('reports a download that finished, even one never seen in progress', () => {
    const running = item({ id: 'a', state: 'progressing', endedAt: null })
    const seen = completedIds([running])
    const done = [item({ id: 'a' }), item({ id: 'b' })]
    expect(newlyCompleted(seen, done, since).map((entry) => entry.id)).toEqual(['a', 'b'])
  })

  it('ignores downloads already seen, older than the window, or not completed', () => {
    const items = [
      item({ id: 'seen' }),
      item({ id: 'old', endedAt: since - 1 }),
      item({ id: 'canceled', state: 'cancelled' }),
      item({ id: 'failed', state: 'interrupted' })
    ]
    expect(newlyCompleted(new Set(['seen']), items, since)).toEqual([])
  })
})
