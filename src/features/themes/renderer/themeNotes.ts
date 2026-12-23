import { t } from '@/shared/renderer/i18n'

function warningsText(count: number): string {
  if (count === 1) {
    return t('1 warning, see the list above.')
  }
  return t('{count} warnings, see the list above.', { count })
}

// What to add after "added" or "now in use": the theme's CSS and the warnings listed above the picker.
export function themeNotes(warnings: string[], hasCss: boolean, customCss: boolean): string {
  let message = ''
  if (hasCss) {
    if (customCss) {
      message += t(' It uses custom CSS.')
    } else {
      message += t(' Its CSS is not applied while Custom theme CSS is off.')
    }
  }
  if (warnings.length > 0) {
    message += ` ${warningsText(warnings.length)}`
  }
  return message
}
