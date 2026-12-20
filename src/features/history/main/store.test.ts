import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { HistoryRepo, pruneProfile } from './store'
import { DEDUPE_WINDOW_MS, MAX_ENTRIES_PER_PROFILE, RETENTION_DAYS } from '../shared/types'

function tempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'pola-history-'))
}

const NOW = Date.UTC(2026, 11, 17, 12, 0, 0)

describe('HistoryRepo', () => {
  it('records visits and dedupes the same URL within five minutes', () => {
    const dir = tempDir()
    const repo = new HistoryRepo(dir, { saveDelayMs: 5 })
    repo.load(NOW)
    const first = repo.record('p1', 'https://example.com/a', 'Page A', NOW)
    const second = repo.record('p1', 'https://example.com/a', 'Page A updated', NOW + 1000)
    expect(second).toBe(first)
    const entries = repo.get().byProfile.p1.entries
    expect(entries).toHaveLength(1)
    expect(entries[0].visitedAt).toBe(NOW + 1000)
    expect(entries[0].title).toBe('Page A updated')
    const third = repo.record('p1', 'https://example.com/a', 'Page A', NOW + 2 * DEDUPE_WINDOW_MS)
    expect(third).not.toBe(first)
    expect(repo.get().byProfile.p1.entries).toHaveLength(2)
    repo.record('p1', 'https://example.com/b', 'Page B', NOW + 2 * DEDUPE_WINDOW_MS + 1000)
    expect(repo.get().byProfile.p1.entries).toHaveLength(3)
    repo.record('p2', 'https://example.com/a', 'Page A', NOW + 2000)
    expect(repo.get().byProfile.p2.entries).toHaveLength(1)
  })

  it('keeps 90 days and caps entries per profile', () => {
    const dir = tempDir()
    const repo = new HistoryRepo(dir, { saveDelayMs: 5 })
    repo.load(NOW)
    const old = NOW - RETENTION_DAYS * 86400000 - 1
    const kept = NOW - (RETENTION_DAYS - 1) * 86400000
    const profile = {
      entries: [
        { id: 'old', url: 'https://old.test/', title: 'Old', visitedAt: old },
        { id: 'kept', url: 'https://kept.test/', title: 'Kept', visitedAt: kept }
      ],
      faviconsByOrigin: {
        'https://old.test': 'data:image/png;base64,AAAA',
        'https://kept.test': 'data:image/png;base64,BBBB'
      }
    }
    pruneProfile(profile, NOW)
    expect(profile.entries.map((entry) => entry.id)).toEqual(['kept'])
    expect(profile.faviconsByOrigin['https://old.test']).toBeUndefined()
    expect(profile.faviconsByOrigin['https://kept.test']).toBe('data:image/png;base64,BBBB')

    const total = MAX_ENTRIES_PER_PROFILE + 5
    for (let index = 0; index < total; index += 1) {
      repo.record('p1', `https://example.com/page-${index}`, 'Page', NOW + index)
    }
    const entries = repo.get().byProfile.p1.entries
    expect(entries).toHaveLength(MAX_ENTRIES_PER_PROFILE)
    expect(entries[0].url).toBe(`https://example.com/page-${total - MAX_ENTRIES_PER_PROFILE}`)
    expect(entries[entries.length - 1].url).toBe(`https://example.com/page-${total - 1}`)
  })

  it('stores favicons per origin and drops orphan ones when entries go away', () => {
    const dir = tempDir()
    const repo = new HistoryRepo(dir, { saveDelayMs: 5 })
    repo.load(NOW)
    const id = repo.record('p1', 'https://example.com/a', 'A', NOW)
    const icon = 'data:image/png;base64,AAAA'
    repo.updateMetadata('p1', id, { title: 'A2', favicon: icon })
    expect(repo.get().byProfile.p1.entries[0].title).toBe('A2')
    expect(repo.get().byProfile.p1.faviconsByOrigin['https://example.com']).toBe(icon)
    expect(repo.query({ profileId: 'p1' }).rows[0].favicon).toBe(icon)
    repo.delete([id])
    expect(repo.get().byProfile.p1).toBeUndefined()
  })

  it('persists to history.json and reloads', () => {
    const dir = tempDir()
    const repo = new HistoryRepo(dir, { saveDelayMs: 5 })
    repo.load(NOW)
    repo.record('p1', 'https://example.com/a', 'A', NOW)
    repo.flush()
    expect(fs.existsSync(path.join(dir, 'history.json'))).toBe(true)
    const reloaded = new HistoryRepo(dir)
    reloaded.load(NOW)
    expect(reloaded.query({ profileId: 'p1' }).rows).toHaveLength(1)
    expect(reloaded.query({ profileId: 'p1' }).rows[0].title).toBe('A')
  })

  it('clears by profile and by since and deletes profiles', () => {
    const dir = tempDir()
    const repo = new HistoryRepo(dir, { saveDelayMs: 5 })
    repo.load(NOW)
    repo.record('p1', 'https://old.test/a', 'Old', NOW - 120000)
    repo.record('p1', 'https://new.test/a', 'New', NOW - 1000)
    repo.record('p2', 'https://other.test/a', 'Other', NOW - 1000)
    repo.clear('p1', NOW - 60000)
    expect(repo.query({ profileId: 'p1' }).rows.map((row) => row.url)).toEqual(['https://old.test/a'])
    expect(repo.query({ profileId: 'p2' }).rows).toHaveLength(1)
    repo.clear(undefined, NOW - 60000)
    expect(repo.query({ profileId: 'p1' }).rows.map((row) => row.url)).toEqual(['https://old.test/a'])
    expect(repo.query({ profileId: 'p2' }).rows).toHaveLength(0)
    repo.clear('p1', undefined)
    expect(repo.query({ profileId: 'p1' }).rows).toHaveLength(0)
    repo.record('p2', 'https://other.test/b', 'Other B', NOW)
    repo.deleteProfile('p2')
    expect(repo.get().byProfile.p2).toBeUndefined()
    expect(repo.get()).toEqual({ byProfile: {} })
  })

  it('deletes single entries and reports whether an URL is still present', () => {
    const dir = tempDir()
    const repo = new HistoryRepo(dir, { saveDelayMs: 5 })
    repo.load(NOW)
    const first = repo.record('p1', 'https://example.com/a', 'A1', NOW - DEDUPE_WINDOW_MS - 10000)
    const second = repo.record('p1', 'https://example.com/a', 'A2', NOW)
    const third = repo.record('p1', 'https://example.com/b', 'B', NOW)
    expect(repo.hasUrl('p1', 'https://example.com/a')).toBe(true)
    const removed = repo.delete([second])
    expect(removed).toEqual([{ profileId: 'p1', url: 'https://example.com/a' }])
    expect(repo.hasUrl('p1', 'https://example.com/a')).toBe(true)
    expect(repo.query({ profileId: 'p1' }).rows.map((row) => row.id)).toEqual([third, first])
    repo.delete([first])
    expect(repo.hasUrl('p1', 'https://example.com/a')).toBe(false)
    expect(repo.hasUrl('p2', 'https://example.com/b')).toBe(false)
  })

  it('falls back to an empty slice when the file is corrupt', () => {
    const dir = tempDir()
    fs.writeFileSync(path.join(dir, 'history.json'), 'not json', 'utf8')
    const repo = new HistoryRepo(dir, { saveDelayMs: 5 })
    repo.load(NOW)
    expect(repo.get()).toEqual({ byProfile: {} })
  })
})
