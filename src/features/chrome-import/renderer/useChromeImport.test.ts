import { describe, expect, it } from 'vitest'

import { foundText, importedText } from './useChromeImport'

describe('Chrome import text', () => {
  it('formats counts with singular and plural labels', () => {
    expect(foundText({ bookmarks: 1, folders: 1 })).toBe('1 bookmark, 1 folder')
    expect(foundText({ bookmarks: 120, folders: 8 })).toBe('120 bookmarks, 8 folders')
  })

  it('formats the imported message with folders, skipped and truncated', () => {
    expect(importedText({ bookmarks: 1, folders: 0 }, 0, 0, 'Chrome')).toBe(
      'Imported 1 bookmark into the “Chrome” space.'
    )
    expect(importedText({ bookmarks: 2, folders: 1 }, 0, 0, 'Chrome (Work)')).toBe(
      'Imported 2 bookmarks and 1 folder into the “Chrome (Work)” space.'
    )
    expect(importedText({ bookmarks: 5, folders: 3 }, 1, 0, 'Chrome')).toBe(
      'Imported 5 bookmarks and 3 folders into the “Chrome” space. Skipped 1 bookmark that was a duplicate or not a web page.'
    )
    expect(importedText({ bookmarks: 5, folders: 0 }, 2, 3, 'Chrome')).toBe(
      'Imported 5 bookmarks into the “Chrome” space. Skipped 2 bookmarks that were duplicates or not web pages. 3 more were left out because Pola imports up to 2,000 at a time.'
    )
  })
})
