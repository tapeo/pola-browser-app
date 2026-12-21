import { DEFAULT_LOCALE, translate, type Locale, type MessageParams } from '@/shared/common/i18n'

let activeLocale: Locale = DEFAULT_LOCALE

export function setMainLocale(locale: Locale): void {
  activeLocale = locale
}

export function mainLocale(): Locale {
  return activeLocale
}

export function t(key: string, params?: MessageParams): string {
  return translate(activeLocale, key, params)
}

export function localizeText(value: string, locale: Locale = activeLocale): string {
  return translate(locale, value)
}

export function localizeCommandTitle(title: string, locale: Locale = activeLocale): string {
  const tabMatch = /^Go to tab (\d+)$/.exec(title)
  if (tabMatch) {
    return translate(locale, 'Go to tab {count}', { count: tabMatch[1] })
  }
  const spaceMatch = /^Go to space (\d+)$/.exec(title)
  if (spaceMatch) {
    return translate(locale, 'Go to space {count}', { count: spaceMatch[1] })
  }
  const deactivateMatch = /^Deactivate (.+)$/.exec(title)
  if (deactivateMatch) {
    return translate(locale, 'Deactivate {device}', { device: translate(locale, deactivateMatch[1]) })
  }
  const showInMatch = /^Show in (.+)$/.exec(title)
  if (showInMatch) {
    return translate(locale, 'Show in {fileManager}', { fileManager: translate(locale, showInMatch[1]) })
  }
  return translate(locale, title)
}
