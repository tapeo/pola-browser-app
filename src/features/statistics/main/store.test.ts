import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { MAX_HOSTS_PER_DAY, RETENTION_DAYS, StatisticsRepo, pruneProfile } from './store'
import type { PendingStats } from '../shared/types'

function tempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'pola-statistics-'))
}

function pendingFor(profileId: string, day: string, host: string, ms: number, visits = 0): PendingStats {
  return { [profileId]: { [day]: { [host]: { ms, visits } } } }
}

describe('StatisticsRepo', () => {
  it('merges pending time and visits into the stored slice', () => {
    const dir = tempDir()
    const repo = new StatisticsRepo(dir, { saveDelayMs: 5 })
    repo.load('2026-12-17')
    repo.commit(pendingFor('p1', '2026-12-17', 'example.com', 5000, 1), {}, '2026-12-17')
    repo.commit(pendingFor('p1', '2026-12-17', 'example.com', 4000, 2), {}, '2026-12-17')
    const stats = repo.get().byProfile.p1.days['2026-12-17']['example.com']
    expect(stats).toEqual({ ms: 9000, visits: 3 })
  })

  it('persists to statistics.json and reloads', () => {
    const dir = tempDir()
    const repo = new StatisticsRepo(dir, { saveDelayMs: 5 })
    repo.load('2026-12-17')
    repo.commit(pendingFor('p1', '2026-12-17', 'example.com', 5000, 1), {}, '2026-12-17')
    repo.flush()
    expect(fs.existsSync(path.join(dir, 'statistics.json'))).toBe(true)
    const reloaded = new StatisticsRepo(dir)
    reloaded.load('2026-12-17')
    expect(reloaded.get().byProfile.p1.days['2026-12-17']['example.com'].ms).toBe(5000)
  })

  it('keeps 30 days and drops older ones', () => {
    const dir = tempDir()
    const repo = new StatisticsRepo(dir, { saveDelayMs: 5 })
    repo.load('2026-12-17')
    const cutoff = '2026-11-18'
    const tooOld = '2026-11-17'
    repo.commit({ p1: { [cutoff]: { 'keep.com': { ms: 1000, visits: 1 } }, [tooOld]: { 'old.com': { ms: 1000, visits: 1 } } } }, {}, '2026-12-17')
    const days = repo.get().byProfile.p1.days
    expect(days[cutoff]).toBeDefined()
    expect(days[tooOld]).toBeUndefined()
    expect(RETENTION_DAYS).toBe(30)
  })

  it('caps hosts per day keeping the highest time then visits', () => {
    const dir = tempDir()
    const repo = new StatisticsRepo(dir, { saveDelayMs: 5 })
    repo.load('2026-12-17')
    const hosts: Record<string, { ms: number; visits: number }> = {}
    const total = MAX_HOSTS_PER_DAY + 5
    for (let index = 0; index < total; index += 1) {
      hosts[`host-${String(index).padStart(3, '0')}.com`] = { ms: index * 1000, visits: 1 }
    }
    repo.commit({ p1: { '2026-12-17': hosts } }, {}, '2026-12-17')
    const stored = repo.get().byProfile.p1.days['2026-12-17']
    expect(Object.keys(stored).length).toBe(MAX_HOSTS_PER_DAY)
    expect(stored['host-000.com']).toBeUndefined()
    expect(stored[`host-${String(total - 1).padStart(3, '0')}.com`]).toBeDefined()
  })

  it('stores live favicons for used hosts and prunes orphan ones', () => {
    const dir = tempDir()
    const repo = new StatisticsRepo(dir, { saveDelayMs: 5 })
    repo.load('2026-12-17')
    const icon = 'data:image/png;base64,AAAA'
    repo.commit(pendingFor('p1', '2026-12-17', 'example.com', 1000, 1), { p1: { 'example.com': icon } }, '2026-12-17')
    expect(repo.get().byProfile.p1.favicons['example.com']).toBe(icon)
    const profile = repo.get().byProfile.p1
    profile.favicons['orphan.com'] = icon
    pruneProfile(profile, '2026-12-17')
    expect(profile.favicons['example.com']).toBe(icon)
    expect(profile.favicons['orphan.com']).toBeUndefined()
  })

  it('falls back to an empty slice when the file is corrupt', () => {
    const dir = tempDir()
    fs.writeFileSync(path.join(dir, 'statistics.json'), 'not json', 'utf8')
    const repo = new StatisticsRepo(dir, { saveDelayMs: 5 })
    repo.load('2026-12-17')
    expect(repo.get()).toEqual({ byProfile: {} })
  })

  it('clears one profile or all profiles and deletes deleted profiles', () => {
    const dir = tempDir()
    const repo = new StatisticsRepo(dir, { saveDelayMs: 5 })
    repo.load('2026-12-17')
    repo.commit(
      { p1: { '2026-12-17': { 'a.com': { ms: 1000, visits: 1 } } }, p2: { '2026-12-17': { 'b.com': { ms: 1000, visits: 1 } } } },
      {},
      '2026-12-17'
    )
    repo.clear('p1')
    expect(repo.get().byProfile.p1).toBeUndefined()
    expect(repo.get().byProfile.p2).toBeDefined()
    repo.deleteProfile('p2')
    expect(repo.get().byProfile).toEqual({})
    repo.commit(pendingFor('p1', '2026-12-17', 'a.com', 1000, 1), {}, '2026-12-17')
    repo.clear()
    expect(repo.get().byProfile).toEqual({})
  })
})
