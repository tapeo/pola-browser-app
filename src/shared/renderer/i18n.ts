import { DEFAULT_LOCALE, translate, type Locale, type MessageParams } from '@/shared/common/i18n'

let activeLocale: Locale = DEFAULT_LOCALE

const DOCUMENT_TITLES: Record<string, string> = {
  settings: 'Pola settings',
  downloads: 'Downloads',
  welcome: 'Welcome to Pola',
  newtab: 'New tab',
  drm: 'DRM not supported'
}

export function setRendererLocale(locale: Locale): void {
  activeLocale = locale
  if (typeof document === 'undefined') {
    return
  }
  document.documentElement.lang = locale
  const section = document.documentElement.dataset.window ?? ''
  const titleKey = DOCUMENT_TITLES[section] ?? 'Pola'
  document.title = translate(locale, titleKey)
}

export function currentLocale(): Locale {
  return activeLocale
}

export function t(key: string, params?: MessageParams): string {
  return translate(activeLocale, key, params)
}
