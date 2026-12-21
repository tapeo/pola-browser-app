import { describe, expect, it } from 'vitest'
import { LOCALES, localeFromTag, resolveLocale, translate } from './i18n'
import { MESSAGES } from './i18n/messages'

describe('locale resolution', () => {
  it('maps language tags and regional locales to the base language', () => {
    expect(localeFromTag('it')).toBe('it')
    expect(localeFromTag('it-IT')).toBe('it')
    expect(localeFromTag('fr_CA')).toBe('fr')
    expect(localeFromTag('DE-de')).toBe('de')
    expect(localeFromTag('es-419')).toBe('es')
    expect(localeFromTag('en-IT')).toBe('en')
    expect(localeFromTag('ja-JP')).toBeNull()
    expect(localeFromTag('')).toBeNull()
  })

  it('honours an explicit language setting', () => {
    expect(resolveLocale('de', ['it-IT'])).toBe('de')
    expect(resolveLocale('es', [])).toBe('es')
  })

  it('detects the system language when the setting is system', () => {
    expect(resolveLocale('system', ['it-IT', 'en-US'])).toBe('it')
    expect(resolveLocale('system', ['fr-FR'])).toBe('fr')
    expect(resolveLocale(undefined, ['de-DE'])).toBe('de')
  })

  it('skips unsupported system locales and falls back to English', () => {
    expect(resolveLocale('system', ['ja-JP', 'es-MX'])).toBe('es')
    expect(resolveLocale('system', ['ja-JP', 'ko-KR'])).toBe('en')
    expect(resolveLocale('system', [])).toBe('en')
  })
})

describe('translations', () => {
  it('interpolates parameters and falls back to the key when unknown', () => {
    expect(translate('it', 'Open {filename}', { filename: 'notes.pdf' })).toBe('Apri notes.pdf')
    expect(translate('en', 'Missing key')).toBe('Missing key')
  })

  it('has a non-empty translation in every locale for every message', () => {
    for (const [key, entry] of Object.entries(MESSAGES)) {
      for (const locale of LOCALES) {
        expect(entry[locale].trim(), `${key} in ${locale}`).not.toBe('')
      }
    }
  })

  it('keeps the same interpolation parameters in every locale', () => {
    const placeholders = (text: string): string[] => {
      const found: string[] = []
      for (const match of text.matchAll(/\{(\w+)\}/g)) {
        if (!found.includes(match[1])) {
          found.push(match[1])
        }
      }
      return found.sort()
    }
    for (const [key, entry] of Object.entries(MESSAGES)) {
      const expected = placeholders(entry.en)
      for (const locale of LOCALES) {
        expect(placeholders(entry[locale]), `${key} in ${locale}`).toEqual(expected)
      }
    }
  })
})
