import { describe, expect, it } from 'vitest'

import { foundText, importedText } from './useArcImport'

describe('Arc import text', () => {
  it('formats found counts with singular, plural and favorites', () => {
    expect(foundText({ spaces: 1, folders: 1, tabs: 1, favorites: 0 })).toBe('1 space, 1 folder, 1 tab')
    expect(foundText({ spaces: 2, folders: 3, tabs: 41, favorites: 5 })).toBe('2 spaces, 3 folders, 41 tabs, 5 favorites')
    expect(foundText({ spaces: 1, folders: 0, tabs: 2, favorites: 1 })).toBe('1 space, 0 folders, 2 tabs, 1 favorite')
  })

  it('formats the imported message with favorites, skipped and truncated', () => {
    expect(importedText({ spaces: 2, folders: 3, tabs: 41, favorites: 0 }, 0, 0)).toBe(
      'Imported 2 spaces, 3 folders and 41 tabs.'
    )
    expect(importedText({ spaces: 2, folders: 3, tabs: 41, favorites: 5 }, 0, 0)).toBe(
      'Imported 2 spaces, 3 folders, 41 tabs and 5 favorites.'
    )
    expect(importedText({ spaces: 1, folders: 0, tabs: 1, favorites: 0 }, 1, 0)).toBe(
      'Imported 1 space, 0 folders and 1 tab. Skipped 1 tab that was a duplicate or not a web page.'
    )
    expect(importedText({ spaces: 2, folders: 3, tabs: 41, favorites: 0 }, 4, 12)).toBe(
      'Imported 2 spaces, 3 folders and 41 tabs. Skipped 4 tabs that were duplicates or not web pages. 12 more were left out because Pola imports up to 2,000 at a time.'
    )
  })
})
