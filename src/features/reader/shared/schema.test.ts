import { describe, expect, it } from 'vitest'
import { READER_SIZE_STEPS, defaultReaderPrefs, readerPrefsSchema, readerReportSchema } from './schema'

describe('reader preferences', () => {
  it('accepts the defaults', () => {
    expect(readerPrefsSchema.safeParse(defaultReaderPrefs()).success).toBe(true)
  })

  it('keeps the text size inside the available steps', () => {
    const prefs = defaultReaderPrefs()
    expect(readerPrefsSchema.safeParse({ ...prefs, size: -1 }).success).toBe(false)
    expect(readerPrefsSchema.safeParse({ ...prefs, size: READER_SIZE_STEPS }).success).toBe(false)
    expect(readerPrefsSchema.safeParse({ ...prefs, size: 1.5 }).success).toBe(false)
  })

  it('rejects unknown themes and fonts', () => {
    expect(readerPrefsSchema.safeParse({ ...defaultReaderPrefs(), theme: 'neon' }).success).toBe(false)
    expect(readerPrefsSchema.safeParse({ ...defaultReaderPrefs(), font: 'comic' }).success).toBe(false)
  })

  it('rejects a page report that is not two booleans', () => {
    expect(readerReportSchema.safeParse({ available: 'yes', open: false }).success).toBe(false)
    expect(readerReportSchema.safeParse(null).success).toBe(false)
  })
})
