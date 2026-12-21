export type Locale = 'en' | 'it' | 'fr' | 'de' | 'es'

export type LanguageSetting = 'system' | Locale

export interface Translation {
  en: string
  it: string
  fr: string
  de: string
  es: string
}

export type MessageParams = Record<string, string | number>
