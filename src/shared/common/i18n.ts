import { MESSAGES } from './i18n/messages'
import type { LanguageSetting, Locale, MessageParams, Translation } from './i18n/types'

export type { LanguageSetting, Locale, MessageParams, Translation } from './i18n/types'

export const LOCALES: readonly Locale[] = ['en', 'it', 'fr', 'de', 'es']
export const DEFAULT_LOCALE: Locale = 'en'
export type MessageKey = keyof typeof MESSAGES

const LANGUAGE_TAGS: Record<string, Locale> = {
  en: 'en',
  it: 'it',
  fr: 'fr',
  de: 'de',
  es: 'es'
}

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && LOCALES.includes(value as Locale)
}

export function isLanguageSetting(value: unknown): value is LanguageSetting {
  return value === 'system' || isLocale(value)
}

export function localeFromTag(tag: string): Locale | null {
  const normalized = tag.trim().toLowerCase().replace(/_/g, '-')
  if (!normalized) {
    return null
  }
  const language = normalized.split('-')[0]
  return LANGUAGE_TAGS[language] ?? null
}

export function resolveLocale(setting: LanguageSetting | undefined, systemLocales: readonly string[] = []): Locale {
  if (setting && setting !== 'system' && isLocale(setting)) {
    return setting
  }
  for (const tag of systemLocales) {
    const locale = localeFromTag(tag)
    if (locale) {
      return locale
    }
  }
  return DEFAULT_LOCALE
}

export function translate(locale: Locale, key: MessageKey | string, params?: MessageParams): string {
  const entry = (MESSAGES as Record<string, Translation>)[key]
  if (!entry) {
    return key
  }
  const template = entry[locale] ?? entry.en
  if (!params) {
    return template
  }
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    if (name in params) {
      return String(params[name])
    }
    return match
  })
}

export function formatNumber(value: number, locale: Locale, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(locale, options).format(value)
}

export function formatDateTime(
  value: number | Date,
  locale: Locale,
  options?: Intl.DateTimeFormatOptions
): string {
  return new Intl.DateTimeFormat(locale, options).format(value)
}

export function formatDate(value: number | Date, locale: Locale, options?: Intl.DateTimeFormatOptions): string {
  return formatDateTime(value, locale, options)
}
