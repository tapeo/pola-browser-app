import { describe, expect, it } from 'vitest'
import type { QuerySuggestion, TabSuggestion, VisitSuggestion } from '@/features/suggestions/shared/types'
import { suggestionText } from './suggestionText'

const VISIT_BASE: Omit<VisitSuggestion, 'kind' | 'url' | 'displayUrl'> = {
  id: 'visit',
  title: 'Example',
  favicon: ''
}

const TAB_BASE: Omit<TabSuggestion, 'kind' | 'url' | 'displayUrl'> = {
  id: 'tab',
  tabId: 't1',
  title: 'Example',
  favicon: '',
  tabKind: 'regular',
  spaceId: 's1',
  spaceName: 'Work',
  spaceEmoji: '💼',
  inActiveSpace: true,
  loaded: true
}

function visit(url: string, displayUrl: string): VisitSuggestion {
  return { ...VISIT_BASE, kind: 'visit', url, displayUrl }
}

function tab(url: string, displayUrl: string): TabSuggestion {
  return { ...TAB_BASE, kind: 'tab', url, displayUrl }
}

describe('suggestionText', () => {
  it('returns the short form for an https address', () => {
    expect(suggestionText(visit('https://example.com/page', 'example.com/page'))).toBe('example.com/page')
  })

  it('keeps the full address when http would become https', () => {
    expect(suggestionText(visit('http://example.com/', 'example.com'))).toBe('http://example.com/')
  })

  it('returns the short form for localhost with a port and path', () => {
    expect(suggestionText(visit('http://localhost:3000/x', 'localhost:3000/x'))).toBe('localhost:3000/x')
  })

  it('keeps the full https address when the short form would become http', () => {
    expect(suggestionText(visit('https://localhost/', 'localhost'))).toBe('https://localhost/')
  })

  it('returns the query of a search suggestion', () => {
    const entry: QuerySuggestion = { id: 'query', kind: 'query', query: 'pola browser' }
    expect(suggestionText(entry)).toBe('pola browser')
  })

  it('completes a tab suggestion with its address', () => {
    expect(suggestionText(tab('https://example.com/page', 'example.com/page'))).toBe('example.com/page')
  })
})
