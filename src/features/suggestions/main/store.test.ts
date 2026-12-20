import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { SuggestionsRepo, MAX_VISITS_PER_PROFILE } from './store'

function tempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'pola-suggestions-'))
}

describe('SuggestionsRepo', () => {
  it('records and dedupes visits per profile', () => {
    const dir = tempDir()
    const repo = new SuggestionsRepo(dir, { saveDelayMs: 5 })
    repo.load()
    const now = Date.UTC(2026, 11, 16)
    repo.recordVisit('p1', 'https://example.com/page?utm_source=x', 'Example', { typed: true, now })
    repo.recordVisit('p1', 'https://example.com/page', 'Example 2', { now: now + 10 })
    repo.recordVisit('p2', 'https://example.com/page', 'Other', { now })
    const p1 = repo.getProfile('p1')
    expect(p1.visits['https://example.com/page'].visitCount).toBe(2)
    expect(p1.visits['https://example.com/page'].typedCount).toBe(1)
    expect(p1.visits['https://example.com/page'].title).toBe('Example 2')
    expect(repo.getProfile('p2').visits['https://example.com/page'].visitCount).toBe(1)
  })

  it('records queries and clears them', () => {
    const dir = tempDir()
    const repo = new SuggestionsRepo(dir, { saveDelayMs: 5 })
    repo.load()
    repo.recordQuery('p1', '  Coffee   Shop ', 10)
    repo.recordQuery('p1', 'coffee shop', 20)
    expect(repo.getProfile('p1').queries['coffee shop'].count).toBe(2)
    repo.clear('p1')
    expect(Object.keys(repo.getProfile('p1').visits).length).toBe(0)
    expect(Object.keys(repo.getProfile('p1').queries).length).toBe(0)
  })

  it('keeps favicons per origin and prunes unused ones', () => {
    const dir = tempDir()
    const repo = new SuggestionsRepo(dir, { saveDelayMs: 5 })
    repo.load()
    const now = Date.UTC(2026, 11, 16)
    repo.recordVisit('p1', 'https://example.com/a', 'A', {
      favicon: 'data:image/png;base64,AAAA',
      now
    })
    expect(repo.getProfile('p1').faviconsByOrigin['https://example.com']).toBe('data:image/png;base64,AAAA')
    repo.updateMetadata('p1', 'https://example.com/a', { title: 'A2' })
    expect(repo.getProfile('p1').visits['https://example.com/a'].title).toBe('A2')
  })

  it('persists to suggestions.json and reloads', () => {
    const dir = tempDir()
    const repo = new SuggestionsRepo(dir, { saveDelayMs: 5 })
    repo.load()
    repo.recordQuery('p1', 'pola', 10)
    repo.flush()
    expect(fs.existsSync(path.join(dir, 'suggestions.json'))).toBe(true)
    const reloaded = new SuggestionsRepo(dir)
    reloaded.load()
    expect(reloaded.getProfile('p1').queries['pola'].count).toBe(1)
  })

  it('prunes visits above the hysteresis cap', () => {
    const dir = tempDir()
    const repo = new SuggestionsRepo(dir, { saveDelayMs: 5 })
    repo.load()
    const now = Date.UTC(2026, 11, 16)
    const total = Math.ceil(MAX_VISITS_PER_PROFILE * 1.1) + 1
    for (let index = 0; index < total; index += 1) {
      repo.recordVisit('p1', `https://example.com/page-${index}`, 'Page', { now })
    }
    const count = Object.keys(repo.getProfile('p1').visits).length
    expect(count).toBeLessThanOrEqual(MAX_VISITS_PER_PROFILE)
  })

  it('clears visits and queries older than since', () => {
    const dir = tempDir()
    const repo = new SuggestionsRepo(dir, { saveDelayMs: 5 })
    repo.load()
    const now = Date.UTC(2026, 11, 16)
    repo.recordVisit('p1', 'https://old.example/page', 'Old', { now: now - 120000 })
    repo.recordVisit('p1', 'https://new.example/page', 'New', { now: now - 1000 })
    repo.recordQuery('p1', 'old query', now - 120000)
    repo.recordQuery('p1', 'new query', now - 1000)
    repo.recordVisit('p2', 'https://new.example/page', 'Other', { now: now - 1000 })
    repo.clear('p1', now - 60000)
    const p1 = repo.getProfile('p1')
    expect(Object.keys(p1.visits)).toEqual(['https://old.example/page'])
    expect(Object.keys(p1.queries)).toEqual(['old query'])
    expect(Object.keys(repo.getProfile('p2').visits)).toEqual(['https://new.example/page'])
  })

  it('forgets a single URL for a profile', () => {
    const dir = tempDir()
    const repo = new SuggestionsRepo(dir, { saveDelayMs: 5 })
    repo.load()
    const now = Date.UTC(2026, 11, 16)
    repo.recordVisit('p1', 'https://example.com/a', 'A', {
      favicon: 'data:image/png;base64,AAAA',
      now
    })
    repo.recordVisit('p1', 'https://example.com/b', 'B', { now })
    repo.forgetUrl('p1', 'https://example.com/a?utm_source=x')
    expect(Object.keys(repo.getProfile('p1').visits)).toEqual(['https://example.com/b'])
    expect(repo.getProfile('p1').faviconsByOrigin['https://example.com']).toBeDefined()
    repo.forgetUrl('p1', 'https://example.com/b')
    expect(Object.keys(repo.getProfile('p1').visits)).toHaveLength(0)
    expect(Object.keys(repo.getProfile('p1').faviconsByOrigin)).toHaveLength(0)
  })
})
