import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { HistoryRepo } from './store'
import { MAX_PAGE } from '../shared/types'

function tempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'pola-history-query-'))
}

const NOW = Date.UTC(2026, 11, 17, 12, 0, 0)

describe('HistoryRepo query', () => {
  it('searches title and URL without case sensitivity', () => {
    const dir = tempDir()
    const repo = new HistoryRepo(dir, { saveDelayMs: 5 })
    repo.load(NOW)
    repo.record('p1', 'https://example.com/coffee', 'Morning coffee', NOW - 3000)
    repo.record('p1', 'https://news.test/world', 'World news', NOW - 2000)
    repo.record('p2', 'https://example.com/COFFEE-shop', 'Shop', NOW - 1000)
    expect(repo.query({ search: 'COFFEE' }).rows.map((row) => row.url).sort()).toEqual([
      'https://example.com/COFFEE-shop',
      'https://example.com/coffee'
    ])
    expect(repo.query({ search: 'world' }).rows.map((row) => row.url)).toEqual(['https://news.test/world'])
    expect(repo.query({ profileId: 'p1', search: 'coffee' }).rows).toHaveLength(1)
    expect(repo.query({ profileId: 'p1', search: 'world' }).rows).toHaveLength(1)
  })

  it('merges profiles and sorts newest first', () => {
    const dir = tempDir()
    const repo = new HistoryRepo(dir, { saveDelayMs: 5 })
    repo.load(NOW)
    repo.record('p1', 'https://a.test/', 'A', NOW - 3000)
    repo.record('p2', 'https://b.test/', 'B', NOW - 1000)
    repo.record('p1', 'https://c.test/', 'C', NOW - 2000)
    const result = repo.query({})
    expect(result.rows.map((row) => row.url)).toEqual(['https://b.test/', 'https://c.test/', 'https://a.test/'])
    expect(result.rows.map((row) => row.profileId)).toEqual(['p2', 'p1', 'p1'])
  })

  it('paginates with the before cursor and reports nextBefore', () => {
    const dir = tempDir()
    const repo = new HistoryRepo(dir, { saveDelayMs: 5 })
    repo.load(NOW)
    for (let index = 0; index < 5; index += 1) {
      repo.record('p1', `https://example.com/${index}`, `Page ${index}`, NOW - 4000 + index * 1000)
    }
    const first = repo.query({ limit: 2 })
    expect(first.rows.map((row) => row.url)).toEqual(['https://example.com/4', 'https://example.com/3'])
    expect(first.nextBefore).toBe(NOW - 1000)
    const second = repo.query({ limit: 2, before: first.nextBefore ?? undefined })
    expect(second.rows.map((row) => row.url)).toEqual(['https://example.com/2', 'https://example.com/1'])
    expect(second.nextBefore).toBe(NOW - 3000)
    const third = repo.query({ limit: 2, before: second.nextBefore ?? undefined })
    expect(third.rows.map((row) => row.url)).toEqual(['https://example.com/0'])
    expect(third.nextBefore).toBeNull()
  })

  it('clamps the limit to the maximum page size', () => {
    expect(MAX_PAGE).toBe(500)
    const dir = tempDir()
    const repo = new HistoryRepo(dir, { saveDelayMs: 5 })
    repo.load(NOW)
    repo.record('p1', 'https://example.com/', 'Page', NOW)
    const result = repo.query({ limit: 99999 })
    expect(result.rows).toHaveLength(1)
    expect(result.nextBefore).toBeNull()
  })
})
