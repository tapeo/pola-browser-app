import { translate, type Locale } from '@/shared/common/i18n'

const GIB = 1024 * 1024 * 1024

export function formatMemory(bytes: number, locale: Locale = 'en'): string {
  if (bytes >= GIB) {
    let value = (bytes / GIB).toFixed(1)
    if (locale !== 'en') {
      value = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(bytes / GIB)
    }
    return translate(locale, '{value} GB', { value })
  }
  let megabytes = String(Math.round(bytes / (1024 * 1024)))
  if (locale !== 'en') {
    megabytes = new Intl.NumberFormat(locale).format(Math.round(bytes / (1024 * 1024)))
  }
  return translate(locale, '{value} MB', { value: megabytes })
}

