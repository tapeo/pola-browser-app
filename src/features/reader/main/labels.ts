import { t } from '@/shared/main/i18n'
import type { ReaderLabels } from '../shared/types'

export function readerLabels(): ReaderLabels {
  return {
    close: t('Close'),
    textSettings: t('Text settings'),
    smallerText: t('Smaller text'),
    largerText: t('Larger text'),
    font: t('Font'),
    serif: t('Serif'),
    sansSerif: t('Sans serif'),
    theme: t('Theme'),
    auto: t('Automatic'),
    light: t('Light'),
    sepia: t('Sepia'),
    dark: t('Dark'),
    readingTime: t('{minutes} min read'),
    notFound: t('No article found on this page'),
    readingView: t('Reading view')
  }
}
